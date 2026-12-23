export default async function handler(req, res) {
  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'id required' });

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
        const shapeRes = await fetch(`https://api.carrismetropolitana.pt/v2/shapes/${pattern.shape_id}`);
        const shape = await shapeRes.json();
        if (Array.isArray(shape)) {
          coordinates = shape.map(p => [p.lon || p.longitude, p.lat || p.latitude]).filter(c => c[0] && c[1]);
        }
      } catch (e) {}
    }

    // Enrich stops with names (sample first few for speed)
    const path = pattern.path || [];
    const stopIds = [...new Set(path.map(p => p.stop_id).filter(Boolean))].slice(0, 30);
    let stopMap = {};
    if (stopIds.length) {
      try {
        const stopsRes = await fetch('https://api.carrismetropolitana.pt/v2/stops');
        const stops = await stopsRes.json();
        stopMap = Object.fromEntries((stops || []).map(s => [s.id, s.name || s.stop_name || s.id]));
      } catch (e) {}
    }

    const enrichedPath = path.map(p => ({
      ...p,
      stop_name: stopMap[p.stop_id] || p.stop_id
    }));

    const origin = enrichedPath[0]?.stop_name || pattern.long_name?.split(' - ')[0] || '';
    const destination = enrichedPath[enrichedPath.length - 1]?.stop_name || pattern.headsign || '';

    res.status(200).json({
      id: pattern.id,
      line_id: pattern.line_id,
      headsign: pattern.headsign,
      long_name: pattern.long_name,
      origin,
      destination,
      coordinates,
      path: enrichedPath.slice(0, 40)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch pattern' });
  }
}