import carrisShapes from '../../lib/carris-shapes.json';

export default async function handler(req, res) {
  const { id, source } = req.query;
  if (!id) return res.status(400).json({ error: 'id required' });

  // Carris: use pre-extracted shapes
  if (source === 'carris' || (id.includes('_') && !id.startsWith('['))) {
    const coords = carrisShapes[id] || carrisShapes[id.split('_')[0] + '_0'] || [];
    if (coords.length > 1) {
      return res.status(200).json({
        id,
        source: 'carris',
        coordinates: coords,
        origin: '',
        destination: '',
        path: []
      });
    }
  }

  // Metropolitana
  let shortId = id;
  const m = String(id).match(/(\d+_\d+_\d+)$/);
  if (m) shortId = m[1];

  try {
    const response = await fetch(`https://api.carrismetropolitana.pt/v2/patterns/${shortId}`);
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