import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useState } from 'react';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const createBusIcon = (line, source) => new L.DivIcon({
  className: 'bus-icon',
  html: `<div style="background:${source === 'carris' ? '#FF3B30' : '#007AFF'};color:white;border-radius:18px;width:40px;height:28px;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:12px;border:2px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.25);letter-spacing:-0.3px;">${line}</div>`,
  iconSize: [40, 28],
  iconAnchor: [20, 14],
  popupAnchor: [0, -16]
});

export default function Map() {
  const [vehicles, setVehicles] = useState([]);
  const [city, setCity] = useState('lisbon');
  const [selectedPattern, setSelectedPattern] = useState(null);
  const [stopsMap, setStopsMap] = useState({});
  const [loadingPattern, setLoadingPattern] = useState(false);

  useEffect(() => {
    // Load stops once
    fetch('/api/stops').then(r => r.json()).then(setStopsMap).catch(() => {});
  }, []);

  useEffect(() => {
    const fetchVehicles = async () => {
      try {
        if (city === 'lisbon') {
          const [metroRes, carrisRes] = await Promise.all([
            fetch('/api/lisbon').then(r => r.json()).catch(() => []),
            fetch('/api/carris').then(r => r.json()).catch(() => [])
          ]);
          const combined = [
            ...(metroRes || []).map(v => ({ ...v, source: 'metro' })),
            ...(carrisRes || []).map(v => ({ ...v, source: 'carris' }))
          ];
          setVehicles(combined);
        } else {
          const res = await fetch('/api/porto');
          const data = await res.json();
          setVehicles(data || []);
        }
      } catch (e) {
        console.error(e);
      }
    };
    fetchVehicles();
    const interval = setInterval(fetchVehicles, 8000);
    return () => clearInterval(interval);
  }, [city]);

  const loadPattern = async (patternId) => {
    if (!patternId) return;
    setLoadingPattern(true);
    setSelectedPattern(null);
    try {
      const res = await fetch(`/api/pattern?id=${encodeURIComponent(patternId)}`);
      const data = await res.json();
      setSelectedPattern(data);
    } catch (e) {
      console.error(e);
    }
    setLoadingPattern(false);
  };

  const patternCoords = selectedPattern?.path
    ?.map(p => {
      const s = stopsMap[p.stop_id];
      return s ? [s.lat, s.lon] : null;
    })
    .filter(Boolean) || [];

  const center = city === 'lisbon' ? [38.7223, -9.1393] : [41.1579, -8.6291];

  return (
    <>
      <div style={{ 
        position: 'absolute', 
        zIndex: 1000, 
        top: 16, 
        left: '50%', 
        transform: 'translateX(-50%)',
        display: 'flex',
        background: 'rgba(255,255,255,0.9)',
        backdropFilter: 'blur(20px)',
        borderRadius: 20,
        padding: 4,
        boxShadow: '0 4px 20px rgba(0,0,0,0.15)'
      }}>
        <button 
          onClick={() => setCity('lisbon')} 
          style={{ 
            padding: '8px 20px', 
            background: city === 'lisbon' ? '#007AFF' : 'transparent', 
            color: city === 'lisbon' ? 'white' : '#007AFF', 
            border: 'none', 
            borderRadius: 16,
            fontWeight: 600,
            fontSize: 15
          }}
        >Lisboa</button>
        <button 
          onClick={() => setCity('porto')} 
          style={{ 
            padding: '8px 20px', 
            background: city === 'porto' ? '#007AFF' : 'transparent', 
            color: city === 'porto' ? 'white' : '#007AFF', 
            border: 'none', 
            borderRadius: 16,
            fontWeight: 600,
            fontSize: 15
          }}
        >Porto</button>
      </div>

      {selectedPattern && (
        <div style={{
          position: 'absolute',
          zIndex: 1000,
          bottom: 20,
          left: 16,
          right: 16,
          background: 'rgba(255,255,255,0.95)',
          backdropFilter: 'blur(20px)',
          borderRadius: 16,
          padding: 12,
          boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
          maxHeight: 180,
          overflow: 'auto',
          fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif'
        }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            Linha {selectedPattern.line_id} — {selectedPattern.headsign}
          </div>
          <div style={{ fontSize: 13, color: '#666' }}>
            {selectedPattern.path?.length || 0} paragens
          </div>
          <button 
            onClick={() => setSelectedPattern(null)} 
            style={{ marginTop: 8, background: '#eee', border: 'none', borderRadius: 8, padding: '6px 12px', fontWeight: 600 }}
          >
            Fechar
          </button>
        </div>
      )}

      <MapContainer center={center} zoom={13} style={{ height: '100vh', width: '100%' }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />

        {patternCoords.length > 1 && (
          <Polyline positions={patternCoords} color="#007AFF" weight={4} opacity={0.7} />
        )}

        {selectedPattern?.path?.map((p, i) => {
          const s = stopsMap[p.stop_id];
          if (!s) return null;
          return (
            <CircleMarker
              key={p.stop_id + i}
              center={[s.lat, s.lon]}
              radius={5}
              pathOptions={{ color: '#007AFF', fillColor: '#fff', fillOpacity: 1, weight: 2 }}
            >
              <Popup>{s.name}</Popup>
            </CircleMarker>
          );
        })}

        {vehicles.map((v) => (
          <Marker
            key={v.id || `${v.lat}-${v.lon}-${v.source}`}
            position={[v.lat, v.lon]}
            icon={createBusIcon(v.line, v.source)}
            eventHandlers={{
              click: () => {
                if (v.source === 'metro' && v.pattern_id) {
                  loadPattern(v.pattern_id);
                }
              }
            }}
          >
            <Popup>
              <div style={{ minWidth: 200, fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif' }}>
                <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>
                  Linha {v.line}
                  {v.source === 'carris' && <span style={{ fontSize: 12, color: '#FF3B30', marginLeft: 6 }}>Carris</span>}
                </div>
                <div style={{ color: '#666', fontSize: 14, marginBottom: 8 }}>
                  {v.status === 'STOPPED_AT' ? 'Parado' : v.status === 'IN_TRANSIT_TO' ? 'Em trânsito' : v.status || 'Em movimento'} • {v.speed || 0} km/h
                </div>
                {v.source === 'metro' && v.pattern_id && (
                  <button 
                    onClick={() => loadPattern(v.pattern_id)} 
                    style={{ 
                      background: '#007AFF', 
                      color: 'white', 
                      border: 'none', 
                      borderRadius: 10, 
                      padding: '8px 12px', 
                      fontWeight: 600,
                      fontSize: 14,
                      width: '100%'
                    }}
                  >
                    Ver linha e paragens
                  </button>
                )}
                {loadingPattern && <div style={{ marginTop: 8, color: '#666' }}>A carregar linha...</div>}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </>
  );
}