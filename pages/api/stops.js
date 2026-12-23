export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate');
  try {
    const response = await fetch('https://api.carrismetropolitana.pt/v2/stops');
    const stops = await response.json();
    const features = (stops || []).filter(s => s.lat && s.lon).map(s => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
      properties: {
        id: String(s.id),
        name: s.short_name || s.long_name || s.id,
        source: 'metropolitana'
      }
    }));

    res.status(200).json({
      type: 'FeatureCollection',
      features
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch stops' });
  }
}