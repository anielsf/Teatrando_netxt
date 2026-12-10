'use client';

import { CarteleraCarousel } from '@/components/CarteleraCarousel';

export function CarteleraCardSkeleton() {
  return (
    <div
      className="card"
      style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <div>
        <div className="skeleton" style={{ width: '100%', height: 185, marginBottom: '0.85rem' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
          <div className="skeleton" style={{ width: 70, height: 22, borderRadius: 100 }} />
          <div className="skeleton" style={{ width: 110, height: 22, borderRadius: 4 }} />
        </div>
        <div className="skeleton" style={{ width: '80%', height: 22, marginBottom: '0.5rem' }} />
        <div className="skeleton" style={{ width: '60%', height: 15, marginBottom: '0.45rem' }} />
        <div className="skeleton" style={{ width: '70%', height: 14, marginBottom: '1rem' }} />
        <div className="skeleton" style={{ width: 130, height: 22, borderRadius: 4, marginBottom: '1rem' }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--color-borde)', paddingTop: '0.85rem' }}>
        <div>
          <div className="skeleton" style={{ width: 65, height: 20, marginBottom: '0.3rem' }} />
          <div className="skeleton" style={{ width: 85, height: 13 }} />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <div className="skeleton" style={{ width: 68, height: 32 }} />
          <div className="skeleton" style={{ width: 78, height: 32 }} />
        </div>
      </div>
    </div>
  );
}

export function CarteleraGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <CarteleraCarousel showControls={false}>
      {Array.from({ length: count }).map((_, i) => (
        <CarteleraCardSkeleton key={i} />
      ))}
    </CarteleraCarousel>
  );
}
