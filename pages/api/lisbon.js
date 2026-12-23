export default async function handler(req, res) {
  try {
    const response = await fetch('https://api.carrismetropolitana.pt/v2/vehicles');
    const data = await response.json();
    const vehicles = (data || []).map(v => ({
      lat: v.lat || v.latitude || 0,
      lon: v.lon || v.longitude || 0,
      route: v.route_short_name || v.line || 'Bus',
      line: v.route_id || '',
      speed: v.speed,
      status: v.current_status,
      bearing: v.bearing
    })).filter(v => v.lat && v.lon);
    res.status(200).json(vehicles.slice(0, 200));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch Lisbon data' });
  }
}