import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

export default function Map3D() {
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const stopMarkersRef = useRef([]);
  const routeLayersRef = useRef([]);
  const stopListRef = useRef(null);
  const prevPositionsRef = useRef({});
  const [city, setCity] = useState('lisbon');
  const [vehicles, setVehicles] = useState([]);
  const [selected, setSelected] = useState(null);
  const [details, setDetails] = useState(null);
  const [stopInfo, setStopInfo] = useState(null);
  const [showStops, setShowStops] = useState(true);

  useEffect(() => {
    if (mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: city === 'lisbon' ? [-9.1393, 38.7223] : [-8.6291, 41.1579],
      zoom: 13.5,
      pitch: 40,
      bearing: -10,
      antialias: true
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    mapRef.current = map;

    map.on('load', async () => {
      try {
        const geo = await fetch('/api/stops').then(r => r.json());
        if (!map.getSource('all-stops')) {
          map.addSource('all-stops', { type: 'geojson', data: geo });
          map.addLayer({
            id: 'all-stops-circle',
            type: 'circle',
            source: 'all-stops',
            minzoom: 13.5,
            paint: {
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 13.5, 2.5, 16, 5],
              'circle-color': '#007AFF',
              'circle-opacity': 0.75,
              'circle-stroke-width': 1,
              'circle-stroke-color': '#fff'
            }
          });
          map.on('click', 'all-stops-circle', async (e) => {
            const f = e.features?.[0];
            if (!f) return;
            const stopId = f.properties.id;
            setSelected(null);
            setDetails(null);
            setStopInfo({ loading: true, stop_id: stopId, stop_name: f.properties.name });
            try {
              const info = await fetch(`/api/stop?id=${encodeURIComponent(stopId)}`).then(r => r.json());
              setStopInfo(info);
            } catch (err) {
              setStopInfo({ error: true, stop_id: stopId });
            }
          });
          map.on('mouseenter', 'all-stops-circle', () => { map.getCanvas().style.cursor = 'pointer'; });
          map.on('mouseleave', 'all-stops-circle', () => { map.getCanvas().style.cursor = ''; });
        }
      } catch (e) {
        console.error('stops layer failed', e);
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('all-stops-circle')) return;
    map.setLayoutProperty('all-stops-circle', 'visibility', showStops ? 'visible' : 'none');
  }, [showStops]);

  useEffect(() => {
    if (!mapRef.current) return;
    const center = city === 'lisbon' ? [-9.1393, 38.7223] : [-8.6291, 41.1579];
    mapRef.current.flyTo({ center, zoom: 13.5, pitch: 40, duration: 1500 });
    setSelected(null);
    setDetails(null);
    setStopInfo(null);
  }, [city]);

  useEffect(() => {
    const fetchVehicles = async () => {
      try {
        if (city === 'lisbon') {
          const data = await fetch('/api/carris').then(r => r.json()).catch(() => []);
          // Track previous positions
          data.forEach(v => {
            if (!v.id || !v.lat || !v.lon) return;
            const prev = prevPositionsRef.current[v.id];
            if (prev) {
              v.prevLat = prev.lat;
              v.prevLon = prev.lon;
            }
            prevPositionsRef.current[v.id] = { lat: v.lat, lon: v.lon };
          });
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
      stopMarkersRef.current.forEach(m => m.remove());
      stopMarkersRef.current = [];
      setDetails(null);
      return;
    }

    const drawRoute = async () => {
      let coords = [];
      let info = null;

      const patternId = selected.route_id || selected.line || selected.id;
      if (patternId) {
        try {
          let url = `/api/pattern?id=${encodeURIComponent(patternId)}&source=${selected.source || ''}`;
          if (selected.lat && selected.lon) {
            url += `&lat=${selected.lat}&lon=${selected.lon}`;
          }
          if (selected.prevLat && selected.prevLon) {
            url += `&prevLat=${selected.prevLat}&prevLon=${selected.prevLon}`;
          }
          if (selected.trip_id) {
            url += `&trip_id=${encodeURIComponent(selected.trip_id)}`;
          }
          const p = await fetch(url).then(r => r.json());
          if (p.coordinates && p.coordinates.length > 1) {
            coords = p.coordinates;
          }
          info = p;
        } catch (e) {}
      }
      setDetails(info);

      stopMarkersRef.current.forEach(m => m.remove());
      stopMarkersRef.current = [];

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

      const lineColor = selected.source === 'carris' ? '#FF3B30' : '#FF9500';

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
          paint: { 'line-color': '#888', 'line-width': 4, 'line-opacity': 0.45 }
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
            'line-color': lineColor,
            'line-width': 6,
            'line-opacity': 0.95
          }
        });
      }

      routeLayersRef.current = [pastId, futureId].filter(id => map.getLayer(id));

      if (info?.path) {
        info.path.forEach(s => {
          if (!s.lat || !s.lon) return;
          const el = document.createElement('div');
          el.style.cssText = `
            width: 12px;
            height: 12px;
            background: ${lineColor};
            border: 2px solid white;
            border-radius: 50%;
            box-shadow: 0 1px 4px rgba(0,0,0,0.4);
          `;
          const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
            .setLngLat([s.lon, s.lat])
            .setPopup(new maplibregl.Popup({ offset: 12 }).setText(s.stop_name || s.stop_id))
            .addTo(map);
          stopMarkersRef.current.push(marker);
        });
      }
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
      el.onclick = () => {
        setStopInfo(null);
        setSelected(v);
      };

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([v.lon, v.lat])
        .addTo(map);

      markersRef.current[v.id || `${v.lat}-${v.lon}`] = marker;
    });
  }, [vehicles]);

  useEffect(() => {
    if (!details?.path || !selected || !stopListRef.current) return;
    const path = details.path;
    let nearestIdx = 0;
    let minD = Infinity;
    path.forEach((s, i) => {
      if (!s.lat || !s.lon) return;
      const d = Math.hypot(s.lon - selected.lon, s.lat - selected.lat);
      if (d < minD) { minD = d; nearestIdx = i; }
    });
    const el = stopListRef.current.children[nearestIdx];
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [details, selected]);

  const getDelayInfo = () => {
    if (!details?.path || !selected) return null;
    const path = details.path;
    if (!path.length) return null;
    let nearest = path[0];
    let minD = Infinity;
    path.forEach(s => {
      if (!s.lat || !s.lon) return;
      const d = Math.hypot(s.lon - selected.lon, s.lat - selected.lat);
      if (d < minD) { minD = d; nearest = s; }
    });
    return nearest;
  };

  const nearestStop = getDelayInfo();

  const openRouteFromStop = (route) => {
    setStopInfo(null);
    setSelected({
      line: route.line,
      route_id: route.pattern_id,
      source: route.source || 'metropolitana',
      lat: stopInfo?.lat || 0,
      lon: stopInfo?.lon || 0
    });
  };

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

      <button onClick={() => setShowStops(s => !s)} style={{
        position: 'absolute',
        zIndex: 10,
        top: 70,
        right: 12,
        background: showStops ? '#007AFF' : 'rgba(255,255,255,0.9)',
        color: showStops ? 'white' : '#007AFF',
        border: 'none',
        borderRadius: 12,
        padding: '8px 12px',
        fontWeight: 600,
        fontSize: 13,
        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
        cursor: 'pointer'
      }}>
        {showStops ? 'Paragens ON' : 'Paragens OFF'}
      </button>

      {stopInfo && (
        <div style={{
          position: 'absolute',
          bottom: 20,
          left: 12,
          right: 12,
          background: 'rgba(255,255,255,0.96)',
          backdropFilter: 'blur(20px)',
          borderRadius: 18,
          padding: '14px 16px',
          boxShadow: '0 8px 30px rgba(0,0,0,0.2)',
          maxHeight: '42vh',
          overflow: 'auto',
          fontSize: 14
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ fontSize: 16 }}>{stopInfo.stop_name || 'Paragem'}</strong>
            <button onClick={() => setStopInfo(null)} style={{ border: 'none', background: 'none', fontSize: 18, cursor: 'pointer' }}>×</button>
          </div>
          {stopInfo.loading ? (
            <div style={{ color: '#666' }}>A carregar carreiras…</div>
          ) : stopInfo.error ? (
            <div style={{ color: '#c00' }}>Erro a carregar</div>
          ) : (
            <div style={{ fontSize: 13 }}>
              {(stopInfo.routes || []).length === 0 && <div style={{ color: '#666' }}>Sem próximas carreiras</div>}
              {(stopInfo.routes || []).map((r, i) => (
                <div key={i} onClick={() => openRouteFromStop(r)} style={{
                  padding: '8px 0',
                  borderBottom: '1px solid #eee',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>Linha {r.line}</div>
                    <div style={{ fontSize: 12, color: '#555' }}>→ {r.destination || 'destino'}</div>
                  </div>
                  {r.arrival && <span style={{ fontSize: 13, color: '#007AFF', fontWeight: 600 }}>{r.arrival}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {selected && !stopInfo && (
        <div style={{
          position: 'absolute',
          bottom: 20,
          left: 12,
          right: 12,
          background: 'rgba(255,255,255,0.96)',
          backdropFilter: 'blur(20px)',
          borderRadius: 18,
          boxShadow: '0 8px 30px rgba(0,0,0,0.2)',
          maxHeight: '50vh',
          display: 'flex',
          flexDirection: 'column',
          fontSize: 14
        }}>
          <div style={{ padding: '14px 16px 8px', flexShrink: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <strong style={{ fontSize: 17 }}>Linha {selected.line}</strong>
              <button onClick={() => setSelected(null)} style={{ border: 'none', background: 'none', fontSize: 18, cursor: 'pointer' }}>×</button>
            </div>
            {details ? (
              <>
                <div style={{ marginBottom: 4, color: '#333' }}>
                  <strong>{details.origin || '—'}</strong> → <strong>{details.destination || details.headsign || '—'}</strong>
                </div>
                {nearestStop && nearestStop.arrival && (
                  <div style={{ fontSize: 13, color: '#333', marginBottom: 4 }}>
                    Próxima paragem estimada: <strong>{nearestStop.stop_name}</strong>
                    {nearestStop.arrival && <span> · horário previsto {nearestStop.arrival}</span>}
                    {nearestStop.delay && <span style={{ color: nearestStop.delay.startsWith('+') ? '#FF3B30' : '#34C759', fontWeight: 600 }}> · {nearestStop.delay}</span>}
                  </div>
                )}
                {details.note && (
                  <div style={{ fontSize: 11, color: '#888', marginBottom: 4, fontStyle: 'italic' }}>{details.note}</div>
                )}
                <div style={{ fontSize: 12, color: '#666' }}>
                  Pontos da rota = paragens oficiais · linha cinza = já feito · cor = falta
                </div>
              </>
            ) : (
              <div style={{ color: '#666' }}>A carregar rota…</div>
            )}
          </div>
          {details && (
            <div ref={stopListRef} style={{ fontSize: 13, overflow: 'auto', flex: 1, padding: '0 16px 14px' }}>
              {(details.path || []).map((s, i) => (
                <div key={i} style={{
                  padding: '4px 0',
                  borderBottom: '1px solid #eee',
                  display: 'flex',
                  justifyContent: 'space-between',
                  color: s.isPast ? '#aaa' : '#000',
                  textDecoration: s.isPast ? 'line-through' : 'none',
                  background: nearestStop && s.stop_id === nearestStop.stop_id ? 'rgba(255,59,48,0.08)' : 'transparent',
                  borderRadius: 4
                }}>
                  <span>{s.stop_name || s.stop_id}</span>
                  <span>
                    {s.arrival && <span style={{ color: s.isPast ? '#aaa' : '#666', fontSize: 12 }}>{s.arrival}</span>}
                    {s.delay && <span style={{ color: s.delay.startsWith('+') ? '#FF3B30' : '#34C759', fontSize: 11, marginLeft: 4 }}>{s.delay}</span>}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}