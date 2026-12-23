import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useState } from 'react';

// Fix Leaflet icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const busIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

export default function Map() {
  const [vehicles, setVehicles] = useState([]);
  const [city, setCity] = useState('lisbon');

  useEffect(() => {
    const fetchVehicles = async () => {
      try {
        let data = [];
        if (city === 'lisbon') {
          const res = await fetch('/api/lisbon');
          data = await res.json();
        } else {
          const res = await fetch('/api/porto');
          data = await res.json();
        }
        setVehicles(data);
      } catch (e) {
        console.error(e);
      }
    };
    fetchVehicles();
    const interval = setInterval(fetchVehicles, 15000);
    return () => clearInterval(interval);
  }, [city]);

  const center = city === 'lisbon' ? [38.7223, -9.1393] : [41.1579, -8.6291];

  return (
    <>
      <div style={{ position: 'absolute', zIndex: 1000, top: 50, left: 10 }}>
        <button onClick={() => setCity('lisbon')} style={{ margin: 5, padding: 10 }}>Lisboa</button>
        <button onClick={() => setCity('porto')} style={{ margin: 5, padding: 10 }}>Porto</button>
      </div>
      <MapContainer center={center} zoom={12} style={{ height: '100vh', width: '100%' }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; OpenStreetMap contributors'
        />
        {vehicles.map((v, i) => (
          <Marker key={i} position={[v.lat, v.lon]} icon={busIcon}>
            <Popup>
              {v.route || 'Vehicle'} - {v.line || ''}<br />
              Speed: {v.speed || 'N/A'}<br />
              Status: {v.status || ''}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </>
  );
}