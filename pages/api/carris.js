import GtfsRealtimeBindings from 'gtfs-realtime-bindings';

export default async function handler(req, res) {
  try {
    // Official Carris GTFS-RT
    let carrisVehicles = [];
    try {
      const response = await fetch('https://gateway.carris.pt/gateway/gtfs/api/v2.11/GTFS/realtime/vehiclepositions');
      const buffer = await response.arrayBuffer();
      const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(buffer));
      carrisVehicles = (feed.entity || []).map(entity => {
        const v = entity.vehicle;
        if (!v || !v.position) return null;
        const pos = v.position;
        const routeId = v.trip?.routeId || v.vehicle?.label || '?';
        let line = routeId;
        const numMatch = String(routeId).match(/(\d+)/);
        if (numMatch) line = numMatch[1];
        return {
          id: v.vehicle?.id || entity.id,
          lat: pos.latitude,
          lon: pos.longitude,
          line,
          route_id: routeId,
          speed: pos.speed ? Math.round(pos.speed * 3.6) : 0,
          bearing: pos.bearing || 0,
          status: v.currentStatus || '',
          stop_id: v.stopId || null,
          source: 'carris'
        };
      }).filter(Boolean);
    } catch (e) {
      console.error('Carris feed failed', e);
    }

    // Carris Metropolitana
    let metroVehicles = [];
    try {
      const metroRes = await fetch('https://api.carrismetropolitana.pt/v2/vehicles');
      const metroData = await metroRes.json();
      metroVehicles = (metroData || []).map(v => ({
        id: v.id || v.vehicle_id,
        lat: v.lat || v.latitude,
        lon: v.lon || v.longitude,
        line: String(v.line_id || v.route_id || v.line || '?').replace(/[^0-9]/g, '') || '?',
        route_id: v.line_id || v.route_id,
        speed: v.speed || 0,
        bearing: v.bearing || 0,
        source: 'metropolitana'
      })).filter(v => v.lat && v.lon);
    } catch (e) {
      console.error('Metropolitana feed failed', e);
    }

    const all = [...carrisVehicles, ...metroVehicles];
    res.status(200).json(all);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch vehicle data' });
  }
}