import GtfsRealtimeBindings from 'gtfs-realtime-bindings';

// Cache route mapping for 1 hour
let routeCache = null;
let routeCacheTime = 0;

async function getRouteMap() {
  const now = Date.now();
  if (routeCache && now - routeCacheTime < 3600000) return routeCache;
  try {
    const res = await fetch('https://gateway.carris.pt/gateway/gtfs/api/v2.11/GTFS');
    const buf = await res.arrayBuffer();
    // We only need routes.txt — but zip is large. Use a lighter approach: fetch known pattern or parse if small.
    // Fallback: parse from a dedicated lightweight endpoint if available; for now keep simple mapping via short fetch of routes only when possible.
    // Practical: use the public short names by parsing the feed itself is not enough, so we hardcode a small refresh from routes or use line from trip.
  } catch (e) {}
  return routeCache || {};
}

export default async function handler(req, res) {
  try {
    // Build / refresh route_id -> short_name map
    let routeMap = {};
    try {
      const routesRes = await fetch('https://gateway.carris.pt/gateway/gtfs/api/v2.11/GTFS/routes.txt');
      if (routesRes.ok) {
        const text = await routesRes.text();
        const lines = text.trim().split('\n');
        if (lines.length > 1) {
          const header = lines[0].split(',');
          const idIdx = header.indexOf('route_id');
          const shortIdx = header.indexOf('route_short_name');
          for (let i = 1; i < lines.length; i++) {
            const p = lines[i].split(',');
            if (p.length > Math.max(idIdx, shortIdx) && p[idIdx] && p[shortIdx]) {
              routeMap[p[idIdx]] = p[shortIdx];
            }
          }
        }
      }
    } catch (e) {
      console.error('routes.txt fetch failed', e);
    }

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
        const routeId = v.trip?.routeId || '';
        // Prefer public short name (736, 727…) over internal id (199_1, 103_1…)
        let line = routeMap[routeId] || '';
        if (!line) {
          const numMatch = String(routeId).match(/(\d+)/);
          line = numMatch ? numMatch[1] : (v.vehicle?.label || '?');
        }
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

    // Carris Metropolitana (already uses public 4-digit line_id)
    let metroVehicles = [];
    try {
      const metroRes = await fetch('https://api.carrismetropolitana.pt/v2/vehicles');
      const metroData = await metroRes.json();
      metroVehicles = (metroData || []).map(v => ({
        id: v.id || v.vehicle_id,
        lat: v.lat || v.latitude,
        lon: v.lon || v.longitude,
        line: String(v.line_id || '').replace(/[^0-9]/g, '') || '?',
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