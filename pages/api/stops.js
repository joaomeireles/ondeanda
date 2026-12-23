export default async function handler(req, res) {
  try {
    const response = await fetch('https://api.carrismetropolitana.pt/v2/stops');
    const stops = await response.json();
    // Return a lighter map of id -> {lat, lon, name}
    const map = {};
    for (const s of stops || []) {
      map[s.id] = {
        lat: s.lat,
        lon: s.lon,
        name: s.long_name || s.short_name || s.id
      };
    }
    res.status(200).json(map);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch stops' });
  }
}