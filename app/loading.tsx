import { Navbar } from '@/components/Navbar';
import { CarteleraGridSkeleton } from '@/components/Skeletons';

export default function HomeLoading() {
  return (
    <>
      <Navbar />
      <main style={{ padding: '2rem 0 5rem' }}>
        <div className="contenedor">
          <div className="skeleton" style={{ width: '100%', height: 220, borderRadius: 'var(--border-radius-lg)', marginBottom: '2.5rem' }} />
          <div className="skeleton" style={{ width: 200, height: 32, marginBottom: '1.5rem' }} />
          <CarteleraGridSkeleton count={3} />
        </div>
      </main>
    </>
  );
}
