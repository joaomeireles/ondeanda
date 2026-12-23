import carrisData from '../../lib/carris-data.json';

export default async function handler(req, res) {
  const { id, source } = req.query;
  if (!id) return res.status(400).json({ error: 'id required' });

  // Try Metropolitana first
  try {
    const stopsRes = await fetch('https://api.carrismetropolitana.pt/v2/stops');
    const stops = await stopsRes.json();
    const stop = (stops || []).find(s => s.id === id);
    if (stop) {
      const patternIds = stop.pattern_ids || [];
      const results = [];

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
            stops_count: path.length,
            source: 'metropolitana'
          });
        } catch (e) {}
      }

      return res.status(200).json({
        stop_id: id,
        stop_name: stop.long_name || stop.short_name || id,
        lat: stop.lat,
        lon: stop.lon,
        routes: results
      });
    }
  } catch (e) {}

  // Fallback: Carris stop - find routes that pass through this stop
  try {
    const results = [];
    for (const [routeId, routeData] of Object.entries(carrisData)) {
      const stops = routeData.stops || [];
      const found = stops.find(s => s.stop_id === id);
      if (found) {
        results.push({
          line: routeId.split('_')[0],
          pattern_id: routeId,
          destination: stops[stops.length - 1]?.stop_name || '',
          origin: stops[0]?.stop_name || '',
          stops_count: stops.length,
          source: 'carris'
        });
      }
    }

    if (results.length) {
      return res.status(200).json({
        stop_id: id,
        stop_name: id,
        lat: null,
        lon: null,
        routes: results
      });
    }
  } catch (e) {}

  res.status(404).json({ error: 'Stop not found' });
}