import carrisData from '../../lib/carris-data.json';
import liveSchedules from '../../lib/live-trip-schedules.json';
import metroSchedules from '../../lib/metro-live-schedules.json';

function minutesSinceMidnight(h, m) {
  return h * 60 + m;
}

function calcDelay(arrival, nowMin) {
  if (!arrival) return null;
  const [h, m] = arrival.split(':').map(Number);
  let arrMin = minutesSinceMidnight(h, m);
  // Handle midnight wrap: if arrival is much smaller than now, it's next day
  if (arrMin < nowMin - 12 * 60) arrMin += 24 * 60;
  const diff = nowMin - arrMin;
  if (Math.abs(diff) < 2) return 'no horário';
  return diff > 0 ? `+${diff}min` : `${diff}min`;
}

export default async function handler(req, res) {
  const { id, source, trip_id, lat, lon, prevLat, prevLon } = req.query;
  if (!id) return res.status(400).json({ error: 'id required' });

  if (source === 'carris' || (String(id).includes('_') && !String(id).startsWith('['))) {
    const data = carrisData[id] || carrisData[id.split('_')[0] + '_0'];
    if (data && data.coordinates && data.coordinates.length > 1) {
      const now = new Date();
      const nowMin = minutesSinceMidnight(now.getHours(), now.getMinutes());

      let stops = data.stops || [];
      let note = 'Horários de um serviço representativo.';

      if (lat && lon) {
        const vLat = parseFloat(lat);
        const vLon = parseFloat(lon);
        const pLat = prevLat ? parseFloat(prevLat) : null;
        const pLon = prevLon ? parseFloat(prevLon) : null;

        let bestTrip = null;
        let bestScore = Infinity;

        const routePrefix = id.split('_')[0];
        for (const [tid, tripStops] of Object.entries(liveSchedules)) {
          if (!tid.includes(routePrefix) || !tripStops?.length) continue;

          let nearestUpcoming = null;
          let minDist = Infinity;
          for (const s of tripStops) {
            if (!s.lat || !s.lon || !s.arrival) continue;
            const [h, m] = s.arrival.split(':').map(Number);
            let arrMin = minutesSinceMidnight(h, m);
            if (arrMin < nowMin - 12 * 60) arrMin += 24 * 60;
            if (arrMin < nowMin - 30) continue;
            const d = Math.hypot(s.lon - vLon, s.lat - vLat);
            if (d < minDist) {
              minDist = d;
              nearestUpcoming = s;
            }
          }
          if (!nearestUpcoming) continue;

          // Direction check
          if (pLat && pLon && tripStops.length > 1) {
            const stopIdx = tripStops.findIndex(s => s.stop_id === nearestUpcoming.stop_id);
            if (stopIdx > 0) {
              const prevStop = tripStops[stopIdx - 1];
              if (prevStop.lat && prevStop.lon) {
                const moveVec = [vLon - pLon, vLat - pLat];
                const routeVec = [nearestUpcoming.lon - prevStop.lon, nearestUpcoming.lat - prevStop.lat];
                const dot = moveVec[0] * routeVec[0] + moveVec[1] * routeVec[1];
                if (dot < 0) continue;
              }
            }
          }

          if (minDist < bestScore) {
            bestScore = minDist;
            bestTrip = tripStops;
          }
        }

        if (bestTrip) {
          stops = bestTrip;
          note = 'Horários da viagem atual.';
        }
      } else if (trip_id && liveSchedules[trip_id]) {
        stops = liveSchedules[trip_id];
        note = 'Horários da viagem atual.';
      }

      const path = stops.map(s => {
        let isPast = false;
        let delay = null;
        if (s.arrival) {
          const [h, m] = s.arrival.split(':').map(Number);
          let arrMin = minutesSinceMidnight(h, m);
          if (arrMin < nowMin - 12 * 60) arrMin += 24 * 60;
          isPast = arrMin < nowMin - 5;
          if (!isPast && lat && lon) {
            const d = Math.hypot(s.lon - parseFloat(lon), s.lat - parseFloat(lat));
            if (d < 0.008) {
              delay = calcDelay(s.arrival, nowMin);
            }
          }
        }
        return {
          stop_id: s.stop_id,
          stop_name: s.stop_name || s.stop_id,
          lat: s.lat,
          lon: s.lon,
          arrival: s.arrival,
          isPast,
          delay
        };
      });

      let coordinates = data.coordinates;
      if (path.length > 1 && path[0].lat && path[path.length - 1].lat) {
        const firstStop = [path[0].lon, path[0].lat];
        const shapeStart = coordinates[0];
        const shapeEnd = coordinates[coordinates.length - 1];
        const distStartToFirst = Math.hypot(shapeStart[0] - firstStop[0], shapeStart[1] - firstStop[1]);
        const distEndToFirst = Math.hypot(shapeEnd[0] - firstStop[0], shapeEnd[1] - firstStop[1]);
        if (distEndToFirst < distStartToFirst) {
          coordinates = [...coordinates].reverse();
        }
      }

      const origin = path[0]?.stop_name || '';
      const destination = path[path.length - 1]?.stop_name || '';

      return res.status(200).json({
        id,
        source: 'carris',
        coordinates,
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
    if (!response.ok) return res.status(404).json({ error: 'Pattern not found' });
    const data = await response.json();
    const pattern = Array.isArray(data) ? data[0] : data;
    if (!pattern) return res.status(404).json({ error: 'Pattern not found' });

    let coordinates = [];
    if (pattern.shape_id) {
      try {
        const shapeRes = await fetch(`https://api.carrismetropolitana.pt/v2/shapes/${encodeURIComponent(pattern.shape_id)}`);
        const shape = await shapeRes.json();
        if (shape.geojson?.geometry?.coordinates) coordinates = shape.geojson.geometry.coordinates;
      } catch (e) {}
    }

    let stopMap = {};
    try {
      const stopsRes = await fetch('https://api.carrismetropolitana.pt/v2/stops');
      const stops = await stopsRes.json();
      stopMap = Object.fromEntries((stops || []).map(s => [s.id, { name: s.short_name || s.long_name || s.id, lat: s.lat, lon: s.lon }]));
    } catch (e) {}

    let path = (pattern.path || []).map(p => {
      const st = stopMap[p.stop_id] || {};
      return { stop_id: p.stop_id, stop_name: st.name || p.stop_id, lat: st.lat, lon: st.lon };
    }).filter(s => s.lat && s.lon);

    if (!coordinates.length && path.length > 1) coordinates = path.map(s => [s.lon, s.lat]);

    let note = 'Rota da linha.';
    if (lat && lon) {
      const vLat = parseFloat(lat);
      const vLon = parseFloat(lon);
      const now = new Date();
      const nowMin = minutesSinceMidnight(now.getHours(), now.getMinutes());
      let bestTrip = null;
      let bestScore = Infinity;

      const line = pattern.line_id || shortId.split('_')[0];
      for (const [tid, tripStops] of Object.entries(metroSchedules)) {
        if (!tid.includes(line) || !tripStops?.length) continue;
        let nearest = null;
        let minDist = Infinity;
        for (const s of tripStops) {
          if (!s.lat || !s.lon || !s.arrival) continue;
          const [h, m] = s.arrival.split(':').map(Number);
          let arrMin = minutesSinceMidnight(h, m);
          if (arrMin < nowMin - 12 * 60) arrMin += 24 * 60;
          if (arrMin < nowMin - 30) continue;
          const d = Math.hypot(s.lon - vLon, s.lat - vLat);
          if (d < minDist) {
            minDist = d;
            nearest = s;
          }
        }
        if (nearest && minDist < bestScore) {
          bestScore = minDist;
          bestTrip = tripStops;
        }
      }

      if (bestTrip) {
        path = bestTrip.map(s => {
          let isPast = false;
          let delay = null;
          if (s.arrival) {
            const [h, m] = s.arrival.split(':').map(Number);
            let arrMin = minutesSinceMidnight(h, m);
            if (arrMin < nowMin - 12 * 60) arrMin += 24 * 60;
            isPast = arrMin < nowMin - 5;
            if (!isPast) {
              const d = Math.hypot(s.lon - parseFloat(lon), s.lat - parseFloat(lat));
              if (d < 0.008) {
                delay = calcDelay(s.arrival, nowMin);
              }
            }
          }
          return {
            stop_id: s.stop_id,
            stop_name: s.stop_name || s.stop_id,
            lat: s.lat,
            lon: s.lon,
            arrival: s.arrival,
            isPast,
            delay
          };
        });
        note = 'Horários da viagem atual.';

        if (path.length > 1 && coordinates.length > 1) {
          const firstStop = [path[0].lon, path[0].lat];
          const shapeStart = coordinates[0];
          const shapeEnd = coordinates[coordinates.length - 1];
          const distStart = Math.hypot(shapeStart[0] - firstStop[0], shapeStart[1] - firstStop[1]);
          const distEnd = Math.hypot(shapeEnd[0] - firstStop[0], shapeEnd[1] - firstStop[1]);
          if (distEnd < distStart) {
            coordinates = [...coordinates].reverse();
          }
        }
      }
    }

    res.status(200).json({
      id: pattern.id,
      source: 'metropolitana',
      coordinates,
      origin: path[0]?.stop_name || '',
      destination: path[path.length - 1]?.stop_name || pattern.headsign || '',
      path,
      note
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch pattern' });
  }
}