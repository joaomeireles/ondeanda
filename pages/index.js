import dynamic from 'next/dynamic';

const Map3D = dynamic(() => import('../components/Map3D'), { ssr: false });

export default function Home() {
  return (
    <div style={{ height: '100vh', width: '100vw', margin: 0, padding: 0, overflow: 'hidden' }}>
      <div style={{
        position: 'absolute',
        zIndex: 1000,
        top: 16,
        left: 16,
        background: 'rgba(255,255,255,0.9)',
        backdropFilter: 'blur(20px)',
        padding: '8px 16px',
        borderRadius: 20,
        fontWeight: 700,
        fontSize: 17,
        color: '#1c1c1e',
        boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
        fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
        zIndex: 20
      }}>
        OndeAnda 3D
      </div>
      <Map3D />
    </div>
  );
}