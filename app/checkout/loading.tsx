import { Navbar } from '@/components/Navbar';

export default function CheckoutLoading() {
  return (
    <>
      <Navbar />
      <main style={{ padding: '2rem 0 5rem' }}>
        <div className="contenedor">
          <div className="skeleton" style={{ width: 280, height: 36, marginBottom: '1.5rem' }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
            <div className="card">
              <div className="skeleton" style={{ width: '60%', height: 24, marginBottom: '1rem' }} />
              <div className="skeleton" style={{ width: '100%', height: 120, marginBottom: '1rem' }} />
              <div className="skeleton" style={{ width: '40%', height: 20 }} />
            </div>
            <div className="card">
              <div className="skeleton" style={{ width: '70%', height: 24, marginBottom: '1rem' }} />
              <div className="skeleton" style={{ width: '100%', height: 180, marginBottom: '1rem' }} />
              <div className="skeleton" style={{ width: '100%', height: 44 }} />
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
