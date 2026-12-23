export default async function handler(req, res) {
  try {
    const response = await fetch('https://broker.fiware.urbanplatform.portodigital.pt/v2/entities?q=vehicleType==bus&limit=100');
    const data = await response.json();
    const vehicles = (data || []).map(v => {
      const location = v.location || v.location?.value;
      const coords = location?.coordinates || [0, 0];
      return {
        lat: coords[1] || 0,
        lon: coords[0] || 0,
        route: v.vehicleType || 'Bus',
        line: v.id || '',
        speed: v.speed?.value,
        status: 'Active'
      };
    }).filter(v => v.lat && v.lon);
    res.status(200).json(vehicles);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch Porto data' });
  }
}