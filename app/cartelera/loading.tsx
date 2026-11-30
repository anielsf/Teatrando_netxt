import { Navbar } from '@/components/Navbar';
import { CarteleraGridSkeleton } from '@/components/Skeletons';

export default function CarteleraLoading() {
  return (
    <>
      <Navbar />
      <main style={{ padding: '2rem 0 5rem' }}>
        <div className="contenedor">
          <div className="skeleton" style={{ width: 240, height: 36, marginBottom: '0.75rem' }} />
          <div className="skeleton" style={{ width: '60%', maxWidth: 420, height: 18, marginBottom: '2rem' }} />
          <CarteleraGridSkeleton count={6} />
        </div>
      </main>
    </>
  );
}
