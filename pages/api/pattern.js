export default async function handler(req, res) {
  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'id required' });

  // Extract short pattern id (e.g. 1635_0_2 from [0YAF4][LA77N]1635_0_2)
  let shortId = id;
  const m = String(id).match(/(\d+_\d+_\d+)$/);
  if (m) shortId = m[1];

  try {
    const response = await fetch(`https://api.carrismetropolitana.pt/v2/patterns/${shortId}`);
    const data = await response.json();
    const pattern = Array.isArray(data) ? data[0] : data;

    if (!pattern || !pattern.path) {
      return res.status(404).json({ error: 'Pattern not found' });
    }

    // Optionally enrich with stop coordinates (light version - client can fetch stops if needed)
    res.status(200).json({
      id: pattern.id,
      line_id: pattern.line_id,
      headsign: pattern.headsign,
      long_name: pattern.long_name,
      path: pattern.path.map(p => ({
        stop_id: p.stop_id,
        stop_sequence: p.stop_sequence,
        distance: p.distance
      }))
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch pattern' });
  }
}