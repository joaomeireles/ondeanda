import GtfsRealtimeBindings from 'gtfs-realtime-bindings';

export default async function handler(req, res) {
  try {
    const response = await fetch('https://gateway.carris.pt/gateway/gtfs/api/v2.11/GTFS/realtime/vehiclepositions');
    const buffer = await response.arrayBuffer();
    const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(buffer));

    const vehicles = (feed.entity || []).map(entity => {
      const v = entity.vehicle;
      if (!v || !v.position) return null;
      const pos = v.position;
      const routeId = v.trip?.routeId || v.vehicle?.label || '?';
      // Clean route number if possible
      let line = routeId;
      const numMatch = String(routeId).match(/(\d+)/);
      if (numMatch) line = numMatch[1];

      return {
        id: v.vehicle?.id || entity.id,
        lat: pos.latitude,
        lon: pos.longitude,
        line,
        route_id: routeId,
        speed: pos.speed ? Math.round(pos.speed * 3.6) : 0, // m/s to km/h
        bearing: pos.bearing || 0,
        status: v.currentStatus || '',
        stop_id: v.stopId || null,
        source: 'carris'
      };
    }).filter(Boolean);

    res.status(200).json(vehicles);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch Carris data' });
  }
}