'use client';

import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useAppStore, type Cartelera } from '@/store/appStore';

type HomeObra = Omit<Cartelera, 'visible'> & { visible?: boolean };

export function HomeObraCard({ obra }: { obra: HomeObra }) {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { setCarteleraSeleccionada } = useAppStore();

  const handleClick = () => {
    setCarteleraSeleccionada({ ...obra, visible: obra.visible ?? true } as Cartelera);
    if (!isAuthenticated) {
      router.push('/auth?next=/checkout');
      return;
    }
    router.push('/checkout');
  };

  return (
    <article
      onClick={handleClick}
      className="card"
      style={{ display: 'block', textDecoration: 'none', cursor: 'pointer' }}
    >
      {obra.imagen && (
        <img
          src={obra.imagen}
          alt={obra.obra}
          style={{ width: '100%', height: 180, objectFit: 'cover', borderRadius: 'var(--border-radius)', marginBottom: '1rem' }}
        />
      )}
      <div className="badge badge-usuario" style={{ marginBottom: '0.5rem' }}>{obra.genero || 'Teatro'}</div>
      <h3 style={{ fontFamily: 'var(--font-familia)', marginBottom: '0.25rem' }}>{obra.obra}</h3>
      <p style={{ color: 'var(--color-texto-suave)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>{obra.funcion}</p>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: 'var(--color-texto-muted)', fontSize: '0.82rem' }}>
          {obra.fecha} · {obra.hora?.slice(0, 5)}
        </span>
        <span style={{ color: 'var(--color-primario)', fontWeight: 700 }}>
          ${obra.precio_usd}
        </span>
      </div>
    </article>
  );
}
