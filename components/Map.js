import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useState, useRef } from 'react';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const createBusIcon = (line) => new L.DivIcon({
  className: 'bus-icon',
  html: `<div style="background:#0066cc;color:white;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:11px;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.4);">${line}</div>`,
  iconSize: [36, 36],
  iconAnchor: [18, 18],
  popupAnchor: [0, -18]
});

function AnimatedMarkers({ vehicles }) {
  const map = useMap();
  const markersRef = useRef({});

  useEffect(() => {
    vehicles.forEach(v => {
      const key = v.id || `${v.lat}-${v.lon}`;
      if (markersRef.current[key]) {
        const marker = markersRef.current[key];
        const newPos = [v.lat, v.lon];
        marker.setLatLng(newPos);
        if (v.bearing) marker.setRotationAngle && marker.setRotationAngle(v.bearing);
      }
    });
  }, [vehicles]);

  return null;
}

export default function Map() {
  const [vehicles, setVehicles] = useState([]);
  const [city, setCity] = useState('lisbon');
  const [arrivals, setArrivals] = useState(null);
  const [loadingArrivals, setLoadingArrivals] = useState(false);

  useEffect(() => {
    const fetchVehicles = async () => {
      try {
        const endpoint = city === 'lisbon' ? '/api/lisbon' : '/api/porto';
        const res = await fetch(endpoint);
        const data = await res.json();
        setVehicles(data);
      } catch (e) {
        console.error(e);
      }
    };
    fetchVehicles();
    const interval = setInterval(fetchVehicles, 8000);
    return () => clearInterval(interval);
  }, [city]);

  const loadArrivals = async (stop_id) => {
    if (!stop_id) return;
    setLoadingArrivals(true);
    try {
      const res = await fetch(`/api/arrivals?stop_id=${stop_id}`);
      const data = await res.json();
      setArrivals(data);
    } catch (e) {
      setArrivals([]);
    }
    setLoadingArrivals(false);
  };

  const center = city === 'lisbon' ? [38.7223, -9.1393] : [41.1579, -8.6291];

  return (
    <>
      <div style={{ position: 'absolute', zIndex: 1000, top: 50, left: 10 }}>
        <button onClick={() => setCity('lisbon')} style={{ margin: 5, padding: '8px 16px', background: city === 'lisbon' ? '#0066cc' : '#333', color: 'white', border: 'none', borderRadius: 4 }}>Lisboa</button>
        <button onClick={() => setCity('porto')} style={{ margin: 5, padding: '8px 16px', background: city === 'porto' ? '#0066cc' : '#333', color: 'white', border: 'none', borderRadius: 4 }}>Porto</button>
      </div>
      <MapContainer center={center} zoom={12} style={{ height: '100vh', width: '100%' }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; OpenStreetMap contributors'
        />
        <AnimatedMarkers vehicles={vehicles} />
        {vehicles.map((v) => (
          <Marker
            key={v.id || `${v.lat}-${v.lon}`}
            position={[v.lat, v.lon]}
            icon={createBusIcon(v.line)}
            eventHandlers={{
              click: () => {
                setArrivals(null);
                if (v.stop_id) loadArrivals(v.stop_id);
              }
            }}
          >
            <Popup>
              <strong>Linha {v.line}</strong><br />
              Estado: {v.status}<br />
              Velocidade: {v.speed} km/h<br />
              {v.stop_id && <button onClick={() => loadArrivals(v.stop_id)} style={{ marginTop: 8 }}>Ver chegadas nesta paragem</button>}
              {loadingArrivals && <div>A carregar...</div>}
              {arrivals && arrivals.length > 0 && (
                <div style={{ marginTop: 10, maxHeight: 200, overflow: 'auto' }}>
                  <strong>Próximas chegadas:</strong>
                  {arrivals.map((a, i) => (
                    <div key={i} style={{ fontSize: 13, margin: '4px 0' }}>
                      Linha {a.line} — {a.estimated ? new Date(a.estimated).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }) : 'N/A'}
                    </div>
                  ))}
                </div>
              )}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </>
  );
}