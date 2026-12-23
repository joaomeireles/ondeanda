import carrisData from '../../lib/carris-data.json';
import liveSchedules from '../../lib/live-trip-schedules.json';

export default async function handler(req, res) {
  const { id, source, trip_id, lat, lon } = req.query;
  if (!id) return res.status(400).json({ error: 'id required' });

  // Carris: use local extracted shapes + enriched stop sequences
  if (source === 'carris' || (String(id).includes('_') && !String(id).startsWith('['))) {
    const data = carrisData[id] || carrisData[id.split('_')[0] + '_0'];
    if (data && data.coordinates && data.coordinates.length > 1) {
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();

      let stops = data.stops || [];
      let note = 'Horários de um serviço representativo.';

      // Find the best matching trip by vehicle position
      if (lat && lon) {
        const vLat = parseFloat(lat);
        const vLon = parseFloat(lon);
        let bestTrip = null;
        let bestDist = Infinity;

        // Look through all live trips for this route
        const routePrefix = id.split('_')[0];
        for (const [tid, tripStops] of Object.entries(liveSchedules)) {
          if (!tid.includes(routePrefix)) continue;
          if (!tripStops || !tripStops.length) continue;

          // Find nearest stop in this trip to the vehicle
          let nearest = null;
          let minD = Infinity;
          for (const s of tripStops) {
            if (!s.lat || !s.lon) continue;
            const d = Math.hypot(s.lon - vLon, s.lat - vLat);
            if (d < minD) {
              minD = d;
              nearest = s;
            }
          }
          if (nearest && minD < bestDist) {
            bestDist = minD;
            bestTrip = tripStops;
          }
        }

        if (bestTrip) {
          stops = bestTrip;
          note = 'Horários da viagem atual (por posição).';
        }
      } else if (trip_id && liveSchedules[trip_id]) {
        stops = liveSchedules[trip_id];
        note = 'Horários da viagem atual.';
      }

      const path = stops.map(s => {
        let isPast = false;
        if (s.arrival) {
          const [h, m] = s.arrival.split(':').map(Number);
          const arrMin = h * 60 + m;
          isPast = arrMin < nowMin - 5;
        }
        return {
          stop_id: s.stop_id,
          stop_name: s.stop_name || s.stop_id,
          lat: s.lat,
          lon: s.lon,
          arrival: s.arrival,
          isPast
        };
      });

      const origin = path[0]?.stop_name || '';
      const destination = path[path.length - 1]?.stop_name || '';

      return res.status(200).json({
        id,
        source: 'carris',
        coordinates: data.coordinates,
        origin,
        destination,
        path,
        note
      });
    }
  }

  // Metropolitana
  let shortId = String(id);
  const m = shortId.match(/(\d+_\d+_\d+)$/);
  if (m) shortId = m[1];
  else {
    const m2 = shortId.match(/(\d+_\d+)$/);
    if (m2) shortId = m2[1] + '_2';
  }

  try {
    const response = await fetch(`https://api.carrismetropolitana.pt/v2/patterns/${encodeURIComponent(shortId)}`);
    if (!response.ok) {
      return res.status(404).json({ error: 'Pattern not found', shortId });
    }
    const data = await response.json();
    const pattern = Array.isArray(data) ? data[0] : data;
    if (!pattern) return res.status(404).json({ error: 'Pattern not found' });

    let coordinates = [];
    if (pattern.shape_id) {
      try {
        const shapeRes = await fetch(`https://api.carrismetropolitana.pt/v2/shapes/${encodeURIComponent(pattern.shape_id)}`);
        const shape = await shapeRes.json();
        if (shape.geojson?.geometry?.coordinates) {
          coordinates = shape.geojson.geometry.coordinates;
        } else if (Array.isArray(shape.points)) {
          coordinates = shape.points.map(p => [p.lon || p.longitude, p.lat || p.latitude]).filter(c => c[0] && c[1]);
        }
      } catch (e) {}
    }

    let stopMap = {};
    try {
      const stopsRes = await fetch('https://api.carrismetropolitana.pt/v2/stops');
      const stops = await stopsRes.json();
      stopMap = Object.fromEntries((stops || []).map(s => [s.id, {
        name: s.short_name || s.long_name || s.id,
        lat: s.lat,
        lon: s.lon
      }]));
    } catch (e) {}

    const path = (pattern.path || []).map(p => {
      const st = stopMap[p.stop_id] || {};
      return {
        stop_id: p.stop_id,
        stop_sequence: p.stop_sequence,
        stop_name: st.name || p.stop_id,
        lat: st.lat,
        lon: st.lon
      };
    }).filter(s => s.lat && s.lon);

    if (!coordinates.length && path.length > 1) {
      coordinates = path.map(s => [s.lon, s.lat]);
    }

    const origin = path[0]?.stop_name || pattern.long_name?.split(' - ')[0] || '';
    const destination = path[path.length - 1]?.stop_name || pattern.headsign || '';

    res.status(200).json({
      id: pattern.id,
      line_id: pattern.line_id,
      headsign: pattern.headsign,
      long_name: pattern.long_name,
      origin,
      destination,
      coordinates,
      path
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch pattern' });
  }
}