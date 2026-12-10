'use client';

import { useRef, useState, useEffect, useCallback } from 'react';
import styles from './CarteleraCarousel.module.css';

interface CarteleraCarouselProps {
  children: React.ReactNode[];
  showControls?: boolean;
}

export function CarteleraCarousel({ children, showControls = true }: CarteleraCarouselProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(children.length > 1);

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;

    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanPrev(scrollLeft > 4);
    setCanNext(scrollLeft + clientWidth < scrollWidth - 4);

    const firstSlide = el.firstElementChild as HTMLElement | null;
    if (firstSlide) {
      const step = firstSlide.offsetWidth + 20; // gap 1.25rem
      const idx = Math.round(scrollLeft / step);
      setActiveIndex(Math.max(0, Math.min(idx, children.length - 1)));
    }
  }, [children.length]);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [updateScrollState]);

  const scrollBySlide = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const firstSlide = el.firstElementChild as HTMLElement | null;
    const step = firstSlide ? firstSlide.offsetWidth + 20 : el.clientWidth;
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const scrollToIndex = (index: number) => {
    const el = trackRef.current;
    if (!el) return;
    const target = el.children[index] as HTMLElement | undefined;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    }
  };

  return (
    <div className={styles.wrapper}>
      {showControls && children.length > 1 && (
        <button
          type="button"
          onClick={() => scrollBySlide(-1)}
          disabled={!canPrev}
          className={`${styles.navBtn} ${styles.prevBtn}`}
          aria-label="Anterior"
          title="Anterior"
        >
          ‹
        </button>
      )}

      <div ref={trackRef} className={styles.track} onScroll={updateScrollState}>
        {children.map((child, idx) => (
          <div key={idx} className={styles.slide}>
            {child}
          </div>
        ))}
      </div>

      {showControls && children.length > 1 && (
        <button
          type="button"
          onClick={() => scrollBySlide(1)}
          disabled={!canNext}
          className={`${styles.navBtn} ${styles.nextBtn}`}
          aria-label="Siguiente"
          title="Siguiente"
        >
          ›
        </button>
      )}

      {showControls && children.length > 1 && (
        <div className={styles.indicatorBar} aria-label="Indicador de posición">
          {children.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => scrollToIndex(idx)}
              className={`${styles.dot} ${idx === activeIndex ? styles.dotActive : ''}`}
              aria-label={`Ir a cartelera ${idx + 1} de ${children.length}`}
            />
          ))}
          <span className={styles.counter}>
            {activeIndex + 1} / {children.length}
          </span>
        </div>
      )}
    </div>
  );
}
