'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import styles from './CarteleraCarousel.module.css';

interface CarteleraCarouselProps<T> {
  items: T[];
  maxItems?: number;
  renderItem: (item: T, index: number) => React.ReactNode;
  getKey: (item: T) => string | number;
}

export function CarteleraCarousel<T>({
  items,
  maxItems = 8,
  renderItem,
  getKey,
}: CarteleraCarouselProps<T>) {
  const visibleItems = items.slice(0, maxItems);
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(visibleItems.length > 1);

  const updateScrollState = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;

    const { scrollLeft, scrollWidth, clientWidth } = track;
    setCanScrollPrev(scrollLeft > 4);
    setCanScrollNext(scrollLeft + clientWidth < scrollWidth - 4);

    const firstSlide = track.firstElementChild as HTMLElement | null;
    if (firstSlide) {
      const slideWidth = firstSlide.offsetWidth + 24; // 1.5rem gap
      const idx = Math.round(scrollLeft / slideWidth);
      setActiveIndex(Math.max(0, Math.min(idx, visibleItems.length - 1)));
    }
  }, [visibleItems.length]);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [updateScrollState, visibleItems.length]);

  const scrollBySlide = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;
    const firstSlide = track.firstElementChild as HTMLElement | null;
    const step = firstSlide ? firstSlide.offsetWidth + 24 : track.clientWidth * 0.8;
    track.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const scrollToIndex = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const target = track.children[index] as HTMLElement | undefined;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    }
  };

  if (visibleItems.length === 0) {
    return null;
  }

  return (
    <div className={styles.carouselWrapper} role="region" aria-label="Carrusel de cartelera">
      <button
        type="button"
        className={`${styles.navButton} ${styles.prevButton}`}
        onClick={() => scrollBySlide(-1)}
        disabled={!canScrollPrev}
        aria-label="Obra anterior"
      >
        ‹
      </button>

      <div
        ref={trackRef}
        className={styles.carouselTrack}
        onScroll={updateScrollState}
      >
        {visibleItems.map((item, idx) => (
          <div key={getKey(item)} className={styles.carouselSlide}>
            {renderItem(item, idx)}
          </div>
        ))}
      </div>

      <button
        type="button"
        className={`${styles.navButton} ${styles.nextButton}`}
        onClick={() => scrollBySlide(1)}
        disabled={!canScrollNext}
        aria-label="Siguiente obra"
      >
        ›
      </button>

      {visibleItems.length > 1 && (
        <div className={styles.controlsBar} aria-label="Indicadores de carrusel">
          {visibleItems.map((item, idx) => (
            <button
              key={getKey(item)}
              type="button"
              className={`${styles.dot} ${idx === activeIndex ? styles.dotActive : ''}`}
              onClick={() => scrollToIndex(idx)}
              aria-label={`Ir a obra ${idx + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
