import GtfsRealtimeBindings from 'gtfs-realtime-bindings';

// Internal route_id -> public short_name (from official GTFS routes.txt)
const ROUTE_MAP = {
  "165_0": "703", "201_2": "754", "143_1": "720", "116_3": "726", "64_0": "207",
  "190_0": "731", "168_0": "764", "289_3": "60B", "106_0": "750", "195_0": "749",
  "205_4": "734", "146_3": "702", "167_0": "753", "195_5": "749", "77_0": "12E",
  "198_0": "730", "192_0": "774", "221_0": "79B", "121_0": "723", "164_0": "716",
  "236_0": "22B", "136_0": "206", "197_0": "725", "112_1": "767", "147_1": "706",
  "251_0": "49B", "178_3": "724", "151_0": "781", "194_0": "798", "208_2": "26B",
  "123_0": "701", "189_2": "712", "220_0": "73B", "120_0": "799", "109_4": "751",
  "253_0": "67B", "196_0": "722", "109_1": "751", "178_1": "724", "103_1": "727",
  "172_1": "735", "60_0": "201", "250_0": "65B", "150_0": "758", "171_3": "760",
  "122_0": "713", "289_0": "60B", "189_0": "712", "61_1": "202", "168_2": "764",
  "106_3": "750", "227_0": "58B", "158_0": "51E", "203_3": "783", "103_3": "727",
  "152_0": "782", "171_4": "760", "108_3": "746", "146_1": "702", "224_0": "37B",
  "124_0": "773", "100_1": "708", "163_1": "797", "157_0": "97", "76_0": "15E",
  "66_0": "210", "282_0": "763", "211_0": "32B", "111_0": "768", "175_3": "756",
  "199_1": "736", "226_0": "34B", "79_0": "25E", "104_6": "729", "170_4": "717",
  "102_4": "714", "241_0": "61B", "219_0": "76B", "284_0": "55E", "213_0": "24E",
  "167_4": "753", "203_2": "783", "210_0": "31B", "103_2": "727", "110_0": "765",
  "109_3": "751", "204_1": "728", "104_1": "729", "171_0": "760", "204_4": "728",
  "243_0": "13B", "143_0": "720", "116_4": "726", "121_1": "723", "115_0": "794",
  "190_1": "731", "240_0": "55B", "118_0": "755", "212_0": "40B", "112_0": "767",
  "279_0": "72B", "179_0": "778", "173_0": "737", "245_0": "19B", "145_0": "793",
  "117_0": "738", "192_1": "774", "62_0": "203", "248_0": "771", "148_0": "709",
  "170_0": "717", "191_3": "770", "242_0": "10B", "100_3": "708", "136_1": "206",
  "107_2": "732", "114_0": "742", "175_0": "756", "111_2": "768", "247_0": "17B",
  "147_0": "706", "75_0": "28E", "65_0": "208", "193_2": "776", "278_0": "71B",
  "178_0": "724", "199_3": "736", "104_5": "729", "172_0": "735", "123_3": "701",
  "201_0": "754", "101_0": "711", "244_0": "52B", "144_0": "759", "116_0": "726",
  "78_0": "18E", "277_0": "45B", "177_0": "747", "209_0": "29B", "109_0": "751",
  "174_0": "796", "203_0": "783", "103_0": "727", "204_3": "728", "146_0": "702",
  "103_5": "727", "171_2": "760", "200_0": "744", "100_0": "708", "239_0": "46B",
  "161_0": "54E", "197_2": "725", "106_4": "750", "176_0": "705", "205_0": "734",
  "105_0": "718", "147_3": "706", "208_0": "26B", "108_0": "746", "102_0": "714",
  "121_4": "723", "191_0": "770", "169_0": "748", "163_0": "797", "235_0": "88C",
  "107_0": "732", "61_0": "202", "238_0": "64B", "160_0": "53E", "232_0": "41B",
  "199_0": "736", "204_0": "728", "104_0": "729", "193_0": "776", "103_4": "727",
  "171_1": "760", "194_3": "798"
};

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
        const routeId = v.trip?.routeId || '';
        const tripId = v.trip?.tripId || '';
        let line = ROUTE_MAP[routeId] || '';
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
          trip_id: tripId,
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

    // Carris Metropolitana — pass full pattern_id so /api/pattern can resolve the shape
    let metroVehicles = [];
    try {
      const metroRes = await fetch('https://api.carrismetropolitana.pt/v2/vehicles');
      const metroData = await metroRes.json();
      metroVehicles = (metroData || []).map(v => ({
        id: v.id || v.vehicle_id,
        lat: v.lat || v.latitude,
        lon: v.lon || v.longitude,
        line: String(v.line_id || '').replace(/[^0-9]/g, '') || '?',
        route_id: v.pattern_id || v.route_id || v.line_id,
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