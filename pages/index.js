import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';

const MapComponent = dynamic(() => import('../components/Map'), { ssr: false });

export default function Home() {
  return (
    <div style={{ height: '100vh', width: '100vw' }}>
      <h1 style={{ position: 'absolute', zIndex: 1000, background: 'rgba(0,0,0,0.7)', color: 'white', padding: '10px', margin: 0 }}>OndeAnda - Live Transit Lisbon & Porto</h1>
      <MapComponent />
    </div>
  );
}