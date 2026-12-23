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

    // Fetch shape if available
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

    // Fallback: stop coordinates from path
    if (!coordinates.length && pattern.path) {
      const stopIds = [...new Set(pattern.path.map(p => p.stop_id).filter(Boolean))];
      // For simplicity return path stop ids; client can request stops
    }

    res.status(200).json({
      id: pattern.id,
      line_id: pattern.line_id,
      headsign: pattern.headsign,
      coordinates,
      path: pattern.path || []
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch pattern' });
  }
}