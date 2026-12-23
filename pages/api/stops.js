import carrisStops from '../../lib/carris-stops-geo.json';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate');
  try {
    // Metropolitana
    const response = await fetch('https://api.carrismetropolitana.pt/v2/stops');
    const metroStops = await response.json();
    const metroFeatures = (metroStops || []).filter(s => s.lat && s.lon).map(s => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
      properties: {
        id: String(s.id),
        name: s.short_name || s.long_name || s.id,
        source: 'metropolitana'
      }
    }));

    // Carris from local file
    const carrisFeatures = (carrisStops.features || []).map(f => ({
      ...f,
      properties: { ...f.properties, source: 'carris' }
    }));

    res.status(200).json({
      type: 'FeatureCollection',
      features: [...carrisFeatures, ...metroFeatures]
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch stops' });
  }
}