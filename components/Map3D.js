import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

export default function Map3D() {
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const routeLayersRef = useRef([]);
  const [city, setCity] = useState('lisbon');
  const [vehicles, setVehicles] = useState([]);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: city === 'lisbon' ? [-9.1393, 38.7223] : [-8.6291, 41.1579],
      zoom: 14,
      pitch: 55,
      bearing: -15,
      antialias: true
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

    map.on('load', () => {
      // Add 3D buildings
      if (!map.getLayer('3d-buildings')) {
        map.addLayer({
          id: '3d-buildings',
          source: 'openmaptiles',
          'source-layer': 'building',
          type: 'fill-extrusion',
          minzoom: 13,
          filter: ['!=', ['get', 'hide_3d'], true],
          paint: {
            'fill-extrusion-color': [
              'interpolate', ['linear'], ['get', 'render_height'],
              0, '#e0e0e0', 50, '#c0c0c0', 100, '#a0a0a0'
            ],
            'fill-extrusion-height': [
              'interpolate', ['linear'], ['zoom'],
              13, 0,
              16, ['get', 'render_height']
            ],
            'fill-extrusion-base': ['get', 'render_min_height'],
            'fill-extrusion-opacity': 0.75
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
    mapRef.current.flyTo({ center, zoom: 14, pitch: 55, duration: 1500 });
    setSelected(null);
  }, [city]);

  useEffect(() => {
    const fetchVehicles = async () => {
      try {
        if (city === 'lisbon') {
          const data = await fetch('/api/carris').then(r => r.json()).catch(() => []);
          setVehicles(data || []);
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
    const map = mapRef.current;
    if (!map || !selected) {
      routeLayersRef.current.forEach(id => {
        if (map?.getLayer(id)) map.removeLayer(id);
        if (map?.getSource(id)) map.removeSource(id);
      });
      routeLayersRef.current = [];
      return;
    }

    const drawRoute = async () => {
      let coords = [];
      if (selected.source === 'metropolitana' && selected.route_id) {
        try {
          const p = await fetch(`/api/pattern?id=${encodeURIComponent(selected.route_id)}`).then(r => r.json());
          if (p.coordinates && p.coordinates.length > 1) {
            coords = p.coordinates;
          }
        } catch (e) {}
      }

      if (!coords.length) {
        coords = [
          [selected.lon - 0.012, selected.lat - 0.008],
          [selected.lon - 0.006, selected.lat - 0.004],
          [selected.lon, selected.lat],
          [selected.lon + 0.008, selected.lat + 0.006],
          [selected.lon + 0.015, selected.lat + 0.010]
        ];
      }

      const current = [selected.lon, selected.lat];
      let splitIdx = 0;
      let minDist = Infinity;
      coords.forEach((c, i) => {
        const d = Math.hypot(c[0] - current[0], c[1] - current[1]);
        if (d < minDist) { minDist = d; splitIdx = i; }
      });

      const past = coords.slice(0, splitIdx + 1);
      const future = coords.slice(splitIdx);

      const pastId = 'route-past';
      const futureId = 'route-future';

      routeLayersRef.current.forEach(id => {
        if (map.getLayer(id)) map.removeLayer(id);
        if (map.getSource(id)) map.removeSource(id);
      });

      if (past.length > 1) {
        map.addSource(pastId, {
          type: 'geojson',
          data: { type: 'Feature', geometry: { type: 'LineString', coordinates: past } }
        });
        map.addLayer({
          id: pastId,
          type: 'line',
          source: pastId,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#888', 'line-width': 7, 'line-opacity': 0.5 }
        });
      }

      if (future.length > 1) {
        map.addSource(futureId, {
          type: 'geojson',
          data: { type: 'Feature', geometry: { type: 'LineString', coordinates: future } }
        });
        map.addLayer({
          id: futureId,
          type: 'line',
          source: futureId,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': selected.source === 'carris' ? '#FF3B30' : '#FF9500',
            'line-width': 8,
            'line-opacity': 0.95
          }
        });
      }

      routeLayersRef.current = [pastId, futureId].filter(id => map.getLayer(id));
    };

    drawRoute();
  }, [selected]);

  useEffect(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;

    Object.values(markersRef.current).forEach(m => m.remove());
    markersRef.current = {};

    vehicles.forEach(v => {
      if (!v.lat || !v.lon) return;
      const el = document.createElement('div');
      el.style.cssText = `
        background: ${v.source === 'carris' ? '#FF3B30' : v.source === 'metropolitana' ? '#FF9500' : '#007AFF'};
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
      el.onclick = () => setSelected(v);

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
      {selected && (
        <div style={{
          position: 'absolute',
          bottom: 24,
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(0,0,0,0.75)',
          color: 'white',
          padding: '10px 16px',
          borderRadius: 14,
          fontSize: 14,
          backdropFilter: 'blur(10px)'
        }}>
          Linha {selected.line} · cinza = já feito · cor = falta
        </div>
      )}
    </div>
  );
}