'use client';

import { useRef, useState, useEffect, useCallback } from 'react';
import styles from './CarteleraCarousel.module.css';

interface CarteleraCarouselProps {
  children: React.ReactNode[];
  showControls?: boolean;
}

function getItemsPerView(): number {
  if (typeof window === 'undefined') return 1;
  const w = window.innerWidth;
  if (w >= 1280) return 4;
  if (w >= 1024) return 3;
  if (w >= 640) return 2;
  return 1;
}

export function CarteleraCarousel({ children, showControls = true }: CarteleraCarouselProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [itemsPerView, setItemsPerView] = useState(1);
  const [activePage, setActivePage] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(children.length > 1);

  const totalPages = Math.max(1, Math.ceil(children.length / itemsPerView));

  const updateScrollState = useCallback(() => {
    const perView = getItemsPerView();
    setItemsPerView(perView);

    const el = trackRef.current;
    if (!el) return;

    const { scrollLeft, scrollWidth, clientWidth } = el;
    const atStart = scrollLeft <= 4;
    const atEnd = scrollLeft + clientWidth >= scrollWidth - 4;
    setCanPrev(!atStart);
    setCanNext(!atEnd);

    const pages = Math.max(1, Math.ceil(children.length / perView));
    if (atEnd) {
      setActivePage(pages - 1);
    } else if (atStart) {
      setActivePage(0);
    } else {
      const maxScroll = Math.max(1, scrollWidth - clientWidth);
      const ratio = scrollLeft / maxScroll;
      setActivePage(Math.min(pages - 1, Math.round(ratio * (pages - 1))));
    }
  }, [children.length]);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [updateScrollState]);

  const scrollByPage = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth, behavior: 'smooth' });
  };

  const scrollToPage = (pageIndex: number) => {
    const el = trackRef.current;
    if (!el) return;
    const targetIndex = Math.min(pageIndex * itemsPerView, children.length - 1);
    const target = el.children[targetIndex] as HTMLElement | undefined;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    }
  };

  return (
    <div className={styles.wrapper}>
      {showControls && totalPages > 1 && (
        <button
          type="button"
          onClick={() => scrollByPage(-1)}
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

      {showControls && totalPages > 1 && (
        <button
          type="button"
          onClick={() => scrollByPage(1)}
          disabled={!canNext}
          className={`${styles.navBtn} ${styles.nextBtn}`}
          aria-label="Siguiente"
          title="Siguiente"
        >
          ›
        </button>
      )}

      {showControls && totalPages > 1 && (
        <div className={styles.indicatorBar} aria-label="Indicador de página">
          {Array.from({ length: totalPages }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => scrollToPage(idx)}
              className={`${styles.dot} ${idx === activePage ? styles.dotActive : ''}`}
              aria-label={`Ir a página ${idx + 1} de ${totalPages}`}
            />
          ))}
          <span className={styles.counter}>
            {activePage + 1} / {totalPages}
          </span>
        </div>
      )}
    </div>
  );
}
