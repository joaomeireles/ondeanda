import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

export default function Map3D() {
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const [city, setCity] = useState('lisbon');
  const [vehicles, setVehicles] = useState([]);

  useEffect(() => {
    if (mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: 'https://demotiles.maplibre.org/style.json',
      center: city === 'lisbon' ? [-9.1393, 38.7223] : [-8.6291, 41.1579],
      zoom: 13,
      pitch: 50,
      bearing: -20,
      antialias: true
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

    map.on('load', () => {
      // Try to add 3D buildings if the style supports it
      if (!map.getLayer('3d-buildings')) {
        map.addLayer({
          id: '3d-buildings',
          source: 'openmaptiles',
          'source-layer': 'building',
          type: 'fill-extrusion',
          minzoom: 13,
          paint: {
            'fill-extrusion-color': '#aaa',
            'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 16, ['get', 'height']],
            'fill-extrusion-base': ['get', 'min_height'],
            'fill-extrusion-opacity': 0.6
          }
        });
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    const center = city === 'lisbon' ? [-9.1393, 38.7223] : [-8.6291, 41.1579];
    mapRef.current.flyTo({ center, zoom: 13, pitch: 50, duration: 1500 });
  }, [city]);

  useEffect(() => {
    const fetchVehicles = async () => {
      try {
        if (city === 'lisbon') {
          const [metro, carris] = await Promise.all([
            fetch('/api/lisbon').then(r => r.json()).catch(() => []),
            fetch('/api/carris').then(r => r.json()).catch(() => [])
          ]);
          setVehicles([
            ...(metro || []).map(v => ({ ...v, source: 'metro' })),
            ...(carris || []).map(v => ({ ...v, source: 'carris' }))
          ]);
        } else {
          const data = await fetch('/api/porto').then(r => r.json()).catch(() => []);
          setVehicles(data || []);
        }
      } catch (e) {
        console.error(e);
      }
    };
    fetchVehicles();
    const id = setInterval(fetchVehicles, 8000);
    return () => clearInterval(id);
  }, [city]);

  useEffect(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;

    // Remove old markers
    Object.values(markersRef.current).forEach(m => m.remove());
    markersRef.current = {};

    vehicles.forEach(v => {
      if (!v.lat || !v.lon) return;
      const el = document.createElement('div');
      el.className = 'bus-marker';
      el.style.cssText = `
        background: ${v.source === 'carris' ? '#FF3B30' : '#007AFF'};
        color: white;
        border-radius: 16px;
        padding: 4px 8px;
        font-weight: 700;
        font-size: 12px;
        border: 2px solid white;
        box-shadow: 0 2px 6px rgba(0,0,0,0.3);
        white-space: nowrap;
        cursor: pointer;
      `;
      el.textContent = v.line || '?';

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([v.lon, v.lat])
        .addTo(map);

      markersRef.current[v.id || `${v.lat}-${v.lon}`] = marker;
    });
  }, [vehicles]);

  return (
    <div style={{ height: '100vh', width: '100%', position: 'relative' }}>
      <div ref={mapContainer} style={{ height: '100%', width: '100%' }} />
      <div style={{
        position: 'absolute',
        zIndex: 10,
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
        <button onClick={() => setCity('lisbon')} style={{
          padding: '8px 20px',
          background: city === 'lisbon' ? '#007AFF' : 'transparent',
          color: city === 'lisbon' ? 'white' : '#007AFF',
          border: 'none',
          borderRadius: 16,
          fontWeight: 600,
          fontSize: 15
        }}>Lisboa</button>
        <button onClick={() => setCity('porto')} style={{
          padding: '8px 20px',
          background: city === 'porto' ? '#007AFF' : 'transparent',
          color: city === 'porto' ? 'white' : '#007AFF',
          border: 'none',
          borderRadius: 16,
          fontWeight: 600,
          fontSize: 15
        }}>Porto</button>
      </div>
    </div>
  );
}