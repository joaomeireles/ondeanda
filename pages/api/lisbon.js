export default async function handler(req, res) {
  try {
    const response = await fetch('https://api.carrismetropolitana.pt/v2/vehicles');
    const data = await response.json();
    const vehicles = (data || []).map(v => ({
      id: v.id,
      lat: v.lat || 0,
      lon: v.lon || 0,
      line: v.line_id || v.route_short_name || '?',
      route_id: v.route_id || '',
      pattern_id: v.pattern_id || null,
      stop_id: v.stop_id || null,
      speed: v.speed || 0,
      status: v.current_status || '',
      bearing: v.bearing || 0,
      trip_id: v.trip_id || null,
      timestamp: v.timestamp
    })).filter(v => v.lat && v.lon);
    res.status(200).json(vehicles.slice(0, 300));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch Lisbon data' });
  }
}