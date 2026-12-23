export default async function handler(req, res) {
  const { id, source } = req.query;
  if (!id) return res.status(400).json({ error: 'id required' });

  // Metropolitana: find stop and its patterns
  try {
    const stopsRes = await fetch('https://api.carrismetropolitana.pt/v2/stops');
    const stops = await stopsRes.json();
    const stop = (stops || []).find(s => s.id === id);
    if (!stop) return res.status(404).json({ error: 'Stop not found' });

    const patternIds = stop.pattern_ids || [];
    const results = [];

    // Fetch up to 8 patterns to keep response fast
    for (const pid of patternIds.slice(0, 8)) {
      try {
        const pRes = await fetch(`https://api.carrismetropolitana.pt/v2/patterns/${pid}`);
        const pData = await pRes.json();
        const pattern = Array.isArray(pData) ? pData[0] : pData;
        if (!pattern) continue;

        const path = pattern.path || [];
        results.push({
          line: pattern.line_id || pattern.short_name,
          pattern_id: pid,
          destination: pattern.headsign || '',
          origin: path[0] ? path[0].stop_id : '',
          stops_count: path.length
        });
      } catch (e) {}
    }

    res.status(200).json({
      stop_id: id,
      stop_name: stop.long_name || stop.short_name || id,
      lat: stop.lat,
      lon: stop.lon,
      routes: results
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch stop data' });
  }
}