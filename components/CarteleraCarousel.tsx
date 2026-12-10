'use client';

import { useRef } from 'react';
import styles from './CarteleraCarousel.module.css';

interface CarteleraCarouselProps {
  children: React.ReactNode[];
  showControls?: boolean;
}

export function CarteleraCarousel({ children, showControls = true }: CarteleraCarouselProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);

  const scrollByPage = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div className={styles.wrapper}>
      {showControls && children.length > 1 && (
        <div className={styles.controls}>
          <button
            type="button"
            onClick={() => scrollByPage(-1)}
            className={styles.navBtn}
            aria-label="Anterior"
            title="Anterior"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => scrollByPage(1)}
            className={styles.navBtn}
            aria-label="Siguiente"
            title="Siguiente"
          >
            ›
          </button>
        </div>
      )}

      <div ref={trackRef} className={styles.track}>
        {children.map((child, idx) => (
          <div key={idx} className={styles.slide}>
            {child}
          </div>
        ))}
      </div>
    </div>
  );
}
