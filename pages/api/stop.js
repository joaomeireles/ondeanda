import carrisData from '../../lib/carris-data.json';
import liveSchedules from '../../lib/live-trip-schedules.json';
import metroSchedules from '../../lib/metro-live-schedules.json';

export default async function handler(req, res) {
  const { id, source } = req.query;
  if (!id) return res.status(400).json({ error: 'id required' });

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  // Try Metropolitana first
  try {
    const stopsRes = await fetch('https://api.carrismetropolitana.pt/v2/stops');
    const stops = await stopsRes.json();
    const stop = (stops || []).find(s => s.id === id);
    if (stop) {
      const results = [];

      // Find upcoming trips that stop here
      for (const [tid, tripStops] of Object.entries(metroSchedules)) {
        const stopEntry = tripStops.find(s => s.stop_id === id);
        if (!stopEntry || !stopEntry.arrival) continue;
        const [h, m] = stopEntry.arrival.split(':').map(Number);
        const arrMin = h * 60 + m;
        if (arrMin < nowMin - 2) continue; // skip past

        const line = tid.split(']')[2]?.split('_')[0] || tid;
        results.push({
          line,
          pattern_id: tid,
          destination: tripStops[tripStops.length - 1]?.stop_name || '',
          arrival: stopEntry.arrival,
          source: 'metropolitana'
        });
      }

      results.sort((a, b) => a.arrival.localeCompare(b.arrival));

      return res.status(200).json({
        stop_id: id,
        stop_name: stop.long_name || stop.short_name || id,
        lat: stop.lat,
        lon: stop.lon,
        routes: results.slice(0, 12)
      });
    }
  } catch (e) {}

  // Carris stop
  try {
    const results = [];
    for (const [tid, tripStops] of Object.entries(liveSchedules)) {
      const stopEntry = tripStops.find(s => s.stop_id === id);
      if (!stopEntry || !stopEntry.arrival) continue;
      const [h, m] = stopEntry.arrival.split(':').map(Number);
      const arrMin = h * 60 + m;
      if (arrMin < nowMin - 2) continue;

      const line = tid.split('_')[2] || tid;
      results.push({
        line,
        pattern_id: tid,
        destination: tripStops[tripStops.length - 1]?.stop_name || '',
        arrival: stopEntry.arrival,
        source: 'carris'
      });
    }

    results.sort((a, b) => a.arrival.localeCompare(b.arrival));

    if (results.length) {
      return res.status(200).json({
        stop_id: id,
        stop_name: id,
        lat: null,
        lon: null,
        routes: results.slice(0, 12)
      });
    }
  } catch (e) {}

  res.status(404).json({ error: 'Stop not found' });
}