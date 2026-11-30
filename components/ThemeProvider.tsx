/**
 * ThemeProvider — Inyecta las variables CSS del tema estacional activo
 * Se ejecuta en el cliente y actualiza las CSS Variables en :root
 */
'use client';

import { useEffect } from 'react';
import { useAppStore, type SeasonalTheme } from '@/store/appStore';

function applyThemeToCSSVars(tema: SeasonalTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  // Colores Base
  root.style.setProperty('--color-primario',    tema.color_primario);
  root.style.setProperty('--color-secundario',  tema.color_secundario);
  root.style.setProperty('--color-acento',      tema.color_acento);
  root.style.setProperty('--color-fondo',       tema.color_fondo);
  root.style.setProperty('--color-texto',       tema.color_texto);
  root.style.setProperty('--color-texto-suave', tema.color_texto_suave);
  root.style.setProperty('--border-radius',     tema.border_radius);

  // Border-radius derivados para componentes grandes (cards, modales, etc.)
  const brNum = parseInt(tema.border_radius, 10);
  if (!isNaN(brNum)) {
    root.style.setProperty('--border-radius-lg', `${Math.round(brNum * 1.5)}px`);
    root.style.setProperty('--border-radius-xl', `${Math.round(brNum * 2)}px`);
  }

  // Tipografía con selector de fallback inteligente (sans vs serif)
  const isSans = ['Plus Jakarta Sans', 'Outfit', 'Inter', 'Sora', 'system-ui', 'sans-serif'].some((f) =>
    tema.font_familia?.toLowerCase().includes(f.toLowerCase())
  );
  root.style.setProperty(
    '--font-familia',
    `'${tema.font_familia}', ${isSans ? 'Inter, system-ui, sans-serif' : 'Georgia, serif'}`
  );

  // ── Detección de tema claro vs oscuro ──────────────────────────
  // Calcula la luminancia del color de fondo para saber si es claro u oscuro
  const hexToRgb = (hex: string) => {
    const h = hex.replace('#', '');
    const r = parseInt(h.slice(0, 2), 16) / 255;
    const g = parseInt(h.slice(2, 4), 16) / 255;
    const b = parseInt(h.slice(4, 6), 16) / 255;
    return { r, g, b };
  };
  const { r, g, b } = hexToRgb(tema.color_fondo.slice(0, 7));
  const luminancia = 0.299 * r + 0.587 * g + 0.114 * b;
  const esTemaClaro = luminancia > 0.5;

  root.setAttribute('data-tema', esTemaClaro ? 'claro' : 'oscuro');

  // ── Tokens de superficie y borde ──────────────────────────────
  const cfg = tema.configuracion || {};

  let superficie: string;
  let borde: string;
  let textoMuted: string;
  let panelAlt: string;
  let panelSunken: string;
  let sombraCard: string;

  if (esTemaClaro) {
    // Tema claro: siempre superficies claras y bordes sutiles oscuros (evita tarjetas oscuras en modo claro)
    superficie  = '#FFFFFF';
    panelAlt    = '#F3F4F6';
    panelSunken = '#E5E7EB';
    borde       = 'rgba(15, 23, 42, 0.12)';
    textoMuted  = '#64748B';
    sombraCard  = '0 4px 20px rgba(15, 23, 42, 0.08)';
  } else if (cfg.panel) {
    // Tema oscuro con configuración explícita desde JSONB
    superficie   = cfg.panel;
    panelAlt     = cfg.panel_alt    || '#37205E';
    panelSunken  = cfg.panel_sunken || '#150A26';
    borde        = cfg.line         || 'rgba(255, 255, 255, 0.12)';
    textoMuted   = cfg.text_muted   || tema.color_texto_suave;
    sombraCard   = '0 8px 32px rgba(15, 7, 30, 0.55)';
  } else {
    // Tema oscuro estándar (Sistema Visual Teatrando)
    superficie  = tema.color_fondo.toUpperCase() === '#1E1035' ? '#2A174A' : tema.color_secundario;
    panelAlt    = tema.color_fondo.toUpperCase() === '#1E1035' ? '#37205E' : '#2a322e';
    panelSunken = tema.color_fondo.toUpperCase() === '#1E1035' ? '#150A26' : '#1a201d';
    borde       = tema.color_fondo.toUpperCase() === '#1E1035' ? '#4C2E7D' : 'rgba(255,255,255,0.12)';
    textoMuted  = tema.color_texto_suave;
    sombraCard  = '0 8px 32px rgba(15, 7, 30, 0.55)';
  }

  root.style.setProperty('--color-superficie', superficie);
  root.style.setProperty('--color-borde',       borde);
  root.style.setProperty('--color-texto-muted', textoMuted);
  root.style.setProperty('--panel-alt',         panelAlt);
  root.style.setProperty('--panel-sunken',      panelSunken);
  root.style.setProperty('--sombra-card',       sombraCard);

  // Sincronizar tokens del Sistema Visual Teatrando para armonía total
  root.style.setProperty('--bg-primary',        tema.color_fondo);
  root.style.setProperty('--bg-surface',        superficie);
  root.style.setProperty('--bg-elevated',       panelAlt);
  root.style.setProperty('--bg-footer',         panelSunken);
  root.style.setProperty('--border-subtle',     borde);
  root.style.setProperty('--brand-crimson',     tema.color_primario);
  root.style.setProperty('--brand-spotlight',   tema.color_acento);
  root.style.setProperty('--text-primary',      tema.color_texto);
  root.style.setProperty('--text-secondary',    tema.color_texto_suave);
  root.style.setProperty('--text-muted',        textoMuted);

  // Resplandor dinámico basado en el color primario
  root.style.setProperty(
    '--sombra-glow',
    `0 0 24px color-mix(in srgb, ${tema.color_primario} ${esTemaClaro ? '25%' : '30%'}, transparent)`
  );

  // Tokens de acento adicionales (Microteatral Neón)
  if (cfg.pink)   root.style.setProperty('--color-pink',   cfg.pink);
  if (cfg.cyan)   root.style.setProperty('--color-cyan',   cfg.cyan);
  if (cfg.violet) root.style.setProperty('--color-violet', cfg.violet);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { tema, setTema } = useAppStore();

  useEffect(() => {
    // Aplicar el Sistema Visual Teatrando oficial desde globals.css
    const temaOficial: SeasonalTheme = {
      ...tema,
      color_primario: '#E11D48',
      color_secundario: '#BE123C',
      color_acento: '#FBBF24',
      color_fondo: '#1E1035',
      color_texto: '#FFFBEB',
      color_texto_suave: '#CBD5E1',
      border_radius: '10px',
      font_familia: 'Plus Jakarta Sans',
    };
    setTema(temaOficial);
    applyThemeToCSSVars(temaOficial);

    // Cargar el tema activo desde la API
    // ⚠️  REGLA: si la DB devuelve un tema con color_fondo CLARO (lavender, blanco, etc.)
    //    y no hay una sesión de Admin activa, NO lo aplicamos — el tema oscuro oficial
    //    es el predeterminado permanente de la plataforma.
    fetch('/api/temas')
      .then((res) => res.json())
      .then((temaActivo) => {
        if (!temaActivo?.color_primario) return;

        // Calcular luminancia del fondo recibido
        const h = (temaActivo.color_fondo || '#000000').replace('#', '').slice(0, 6);
        const r = parseInt(h.slice(0, 2), 16) / 255;
        const g = parseInt(h.slice(2, 4), 16) / 255;
        const b = parseInt(h.slice(4, 6), 16) / 255;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const esClaro = lum > 0.5;

        // Solo aplicar si es oscuro, o si el usuario es admin
        // (los admins pueden previsualizar temas claros en /admin)
        const esAdmin = typeof document !== 'undefined' &&
          document.cookie.includes('teatrando_role=admin');

        if (!esClaro || esAdmin) {
          setTema(temaActivo);
          applyThemeToCSSVars(temaActivo);
        }
        // Si es claro y no es admin → mantener el tema oficial oscuro ya aplicado
      })
      .catch(() => {
        // Mantener el tema oficial por defecto si la API falla
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-aplicar cuando el tema cambia (por ejemplo, desde el panel de admin)
  useEffect(() => {
    applyThemeToCSSVars(tema);
  }, [tema]);

  return <>{children}</>;
}
