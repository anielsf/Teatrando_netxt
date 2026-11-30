'use client';

import { useState, useEffect, useCallback } from 'react';
import QRCode from 'qrcode';
import { Modal } from '@/components/Modal';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

interface Ticket {
  id: number;
  ticket_id: string;
  id_obra: string;
  obra: string;
  funcion?: string;
  sala?: string;
  asiento: string;
  fecha_funcion: string;
  hora_funcion?: string;
  precio_usd: number;
  precio_ves?: number;
  tasa_bcv?: number;
  ref_pago: string;
  nombre_cliente: string;
  email_cliente: string;
  fecha_emision?: string;
  estado?: string;
  utilizado?: boolean;
  fecha_utilizacion?: string;
}

export function UserTicketsList() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ticketSeleccionado, setTicketSeleccionado] = useState<Ticket | null>(null);
  const [qrModalUrl, setQrModalUrl] = useState<string>('');
  const [qrsMap, setQrsMap] = useState<Record<string, string>>({});

  const cargarTickets = useCallback(async (silencioso = false) => {
    try {
      const res = await fetch('/api/tickets', { cache: 'no-store' });
      if (!res.ok) throw new Error('No se pudieron obtener los tickets.');
      const data = await res.json();
      const lista: Ticket[] = Array.isArray(data) ? data : [];
      setTickets(lista);
      setTicketSeleccionado((prev) =>
        prev ? lista.find((item) => item.ticket_id === prev.ticket_id) || prev : null
      );

      // Generar QRs solo para los boletos que aún no lo tienen
      setQrsMap((prevQrs) => {
        const faltantes = lista.filter((t) => !prevQrs[t.ticket_id]);
        if (faltantes.length === 0) return prevQrs;

        Promise.all(
          faltantes.map(async (t) => {
            try {
              const url = await QRCode.toDataURL(
                JSON.stringify({
                  ticket: t.ticket_id,
                  obra: t.obra,
                  asiento: t.asiento,
                  fecha: t.fecha_funcion,
                  ref: t.ref_pago,
                }),
                { width: 140, margin: 1, color: { dark: '#0d0507', light: '#f5e6c8' } }
              );
              return [t.ticket_id, url] as const;
            } catch {
              return null;
            }
          })
        ).then((nuevos) => {
          const mapa: Record<string, string> = {};
          for (const par of nuevos) {
            if (par) mapa[par[0]] = par[1];
          }
          if (Object.keys(mapa).length > 0) {
            setQrsMap((curr) => ({ ...curr, ...mapa }));
          }
        });

        return prevQrs;
      });
    } catch (err: any) {
      if (!silencioso) setError(err.message);
    } finally {
      if (!silencioso) setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarTickets(false);

    // 1) Supabase Realtime — escucha cambios instantáneos en la tabla tickets
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel('user-tickets-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tickets' },
        () => {
          cargarTickets(true);
        }
      )
      .subscribe();

    // 2) Polling de respaldo cada 4 s (garantiza tiempo real incluso sin replicación WS)
    const intervalId = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        cargarTickets(true);
      }
    }, 4000);

    // 3) Refrescar al volver a la pestaña
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        cargarTickets(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [cargarTickets]);

  const imprimirBoleto = async (t: Ticket) => {
    // Logo: fetch desde /logo.png → base64 (auto-actualizable: cambia el archivo y el PDF se actualiza)
    let logoBase64 = '';
    try {
      const resp = await fetch('/logo.png');
      const blob = await resp.blob();
      logoBase64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
    } catch { logoBase64 = ''; }

    // Generar QR para la impresión
    let qrDataUrl = qrModalUrl;
    if (!qrDataUrl) {
      try {
        qrDataUrl = await QRCode.toDataURL(
          JSON.stringify({ ticket: t.ticket_id, obra: t.obra, asiento: t.asiento, fecha: t.fecha_funcion, ref: t.ref_pago, cliente: t.nombre_cliente }),
          { width: 240, margin: 1, color: { dark: '#1a0a2e', light: '#fdf4e7' } }
        );
      } catch { qrDataUrl = ''; }
    }

    const estadoTexto = (t.utilizado || t.estado === 'canjeado')
      ? 'CANJEADO (EXPIRADO)'
      : t.estado === 'pendiente'
      ? 'PAGO EN REVISIÓN'
      : t.estado === 'rechazado'
      ? 'PAGO RECHAZADO'
      : 'VÁLIDO PARA ACCESO';
    const estadoColor = (t.utilizado || t.estado === 'canjeado')
      ? '#d97706'
      : t.estado === 'pendiente' ? '#f59e0b'
      : t.estado === 'rechazado' ? '#dc2626'
      : '#16a34a';

    const fechaFmt = t.fecha_funcion ? String(t.fecha_funcion).split('T')[0] : '';
    const horaFmt = t.hora_funcion ? t.hora_funcion.slice(0, 5) : '';
    const precioVES = t.precio_ves ? `Bs. ${Number(t.precio_ves).toLocaleString('es-VE', { minimumFractionDigits: 2 })}` : '';

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Boleto – ${t.obra} – ${t.ticket_id}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; background: #fff; color: #1a0a2e; }
    .ticket {
      max-width: 480px; margin: 20px auto; border: 2.5px solid #7c3aed;
      border-radius: 14px; overflow: hidden; box-shadow: 0 4px 24px rgba(124,58,237,0.12);
    }
    .header {
      background: linear-gradient(135deg, #1a0a2e 0%, #2d1668 100%);
      color: #fff; padding: 1.4rem 1.5rem 1rem; text-align: center;
    }
    .logo { display: flex; align-items: center; justify-content: center; gap: 0.45rem; font-size: 1.1rem; font-weight: 800; letter-spacing: 0.08em; color: #e11d48; margin-bottom: 0.4rem; }
    .logo img { width: 34px; height: 34px; border-radius: 6px; flex-shrink: 0; }
    .obra-title { font-size: 1.5rem; font-weight: 700; color: #fbbf24; margin: 0.3rem 0; }
    .funcion-label { font-size: 0.82rem; color: #c4b5fd; }
    .estado-badge {
      display: inline-block; margin: 0.8rem auto 0;
      padding: 0.3rem 1rem; border-radius: 999px; font-size: 0.78rem;
      font-weight: 700; letter-spacing: 0.06em;
      background: ${estadoColor}22; color: ${estadoColor};
      border: 1.5px solid ${estadoColor};
    }
    .body { display: flex; gap: 1.5rem; padding: 1.4rem; align-items: flex-start; }
    .qr-box { flex-shrink: 0; }
    .qr-box img { width: 140px; height: 140px; display: block; border-radius: 6px; }
    .info-grid { flex: 1; display: grid; gap: 0.55rem; font-size: 0.88rem; }
    .info-row { display: flex; flex-direction: column; }
    .label { font-size: 0.72rem; color: #6b21a8; text-transform: uppercase; letter-spacing: 0.06em; font-weight: 600; }
    .value { font-weight: 700; color: #1a0a2e; font-size: 0.95rem; }
    .value.asiento { color: #16a34a; font-size: 1.15rem; }
    .value.ticket-id { font-family: monospace; font-size: 0.88rem; color: #7c3aed; }
    .footer {
      background: #f5f0ff; border-top: 1.5px dashed #c4b5fd;
      padding: 0.75rem 1.5rem; font-size: 0.72rem; color: #6b21a8;
      text-align: center;
    }
    .footer strong { color: #1a0a2e; }
    .corte { border-top: 2px dashed #c4b5fd; margin: 0 1.5rem; }
    @media print {
      body { background: white; }
      .ticket { box-shadow: none; border: 2px solid #7c3aed; }
    }
  </style>
</head>
<body>
  <div class="ticket">
    <div class="header">
      <div class="logo">${logoBase64 ? `<img src="${logoBase64}" alt="Logo" />` : '🎭'} TEATRANDO</div>
      <div class="obra-title">${t.obra}</div>
      <div class="funcion-label">${t.funcion || 'Función Principal'} · ${t.sala || 'Sala Principal'}</div>
      <div class="estado-badge">${estadoTexto}</div>
    </div>
    <div class="body">
      ${qrDataUrl ? `<div class="qr-box"><img src="${qrDataUrl}" alt="QR de acceso" /></div>` : ''}
      <div class="info-grid">
        <div class="info-row">
          <span class="label">Titular</span>
          <span class="value">${t.nombre_cliente}</span>
        </div>
        <div class="info-row">
          <span class="label">Boleto Nº</span>
          <span class="value ticket-id">${t.ticket_id}</span>
        </div>
        <div class="info-row">
          <span class="label">Fecha y Hora</span>
          <span class="value">${fechaFmt}${horaFmt ? ' · ' + horaFmt : ''}</span>
        </div>
        <div class="info-row">
          <span class="label">Asiento Asignado</span>
          <span class="value asiento">🪑 ${t.asiento}</span>
        </div>
        <div class="info-row">
          <span class="label">Pago</span>
          <span class="value">$${t.precio_usd} USD${precioVES ? ' · ' + precioVES : ''}</span>
        </div>
        <div class="info-row">
          <span class="label">Referencia de Pago</span>
          <span class="value ticket-id">${t.ref_pago}</span>
        </div>
      </div>
    </div>
    <div class="corte"></div>
    <div class="footer">
      Presentar este boleto físico o digital en la taquilla · <strong>teatrando-netxt.vercel.app</strong><br/>
      Este boleto es personal e intransferible. Válido para una sola función.
    </div>
  </div>
  <script>window.onload = () => { window.print(); }</script>
</body>
</html>`;

    const ventana = window.open('', '_blank', 'width=600,height=700');
    if (ventana) {
      ventana.document.write(html);
      ventana.document.close();
    }
  };

  const verDetalleTicket = async (t: Ticket) => {
    setTicketSeleccionado(t);
    try {
      const url = await QRCode.toDataURL(
        JSON.stringify({
          ticket: t.ticket_id,
          obra: t.obra,
          asiento: t.asiento,
          fecha: t.fecha_funcion,
          ref: t.ref_pago,
          cliente: t.nombre_cliente,
        }),
        { width: 220, margin: 1, color: { dark: '#0d0507', light: '#f5e6c8' } }
      );
      setQrModalUrl(url);
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '2rem' }}>
        <div className="spinner" style={{ margin: '0 auto' }} />
        <p style={{ color: 'var(--color-texto-suave)', marginTop: '0.75rem', fontSize: '0.9rem' }}>
          Cargando tus boletos teatrales...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ color: '#ff8099', padding: '1rem', background: 'rgba(139, 26, 46, 0.2)', borderRadius: 'var(--border-radius)' }}>
        ⚠️ {error}
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div
        className="card"
        style={{
          textAlign: 'center',
          padding: '3rem 1.5rem',
          background: 'rgba(255,255,255,0.02)',
          border: '1px dashed var(--color-borde)',
        }}
      >
        <span style={{ fontSize: '2.5rem' }}></span>
        <h3 style={{ fontFamily: 'var(--font-familia)', color: 'var(--color-primario)', margin: '0.75rem 0 0.5rem' }}>
          Aún no tienes boletos comprados
        </h3>
        <p style={{ color: 'var(--color-texto-suave)', maxWidth: 450, margin: '0 auto 1.5rem', fontSize: '0.9rem' }}>
          Descubre las obras en cartelera, selecciona tu butaca y realiza tu pago en Bolívares con Pago Móvil.
        </p>
        <a href="/cartelera" className="btn btn-primario">
          Explorar Cartelera Teatral
        </a>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
        {tickets.map((t) => (
          <div
            key={t.id || t.ticket_id}
            className="card"
            style={{
              padding: '1.5rem',
              border: '1px solid color-mix(in srgb, var(--brand-spotlight, #d4af37) 30%, var(--color-borde))',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            {/* Header del Ticket */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px dashed var(--color-borde)', paddingBottom: '0.75rem', marginBottom: '0.75rem' }}>
              <div>
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <span className="badge badge-usuario" style={{ fontSize: '0.72rem' }}>
                    BOLETO TEATRAL
                  </span>
                  {t.utilizado || t.estado === 'canjeado' ? (
                    <span className="badge badge-admin" style={{ fontSize: '0.7rem', background: 'rgba(234, 179, 8, 0.2)', color: '#facc15', border: '1px solid rgba(234, 179, 8, 0.5)' }}>
                      CANJEADO (EXPIRADO)
                    </span>
                  ) : t.estado === 'pendiente' ? (
                    <span className="badge" style={{ fontSize: '0.7rem', background: 'rgba(245, 158, 11, 0.18)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.5)' }}>
                      ⏳ PAGO EN REVISIÓN
                    </span>
                  ) : t.estado === 'rechazado' ? (
                    <span className="badge" style={{ fontSize: '0.7rem', background: 'rgba(239, 68, 68, 0.18)', color: '#f87171', border: '1px solid rgba(239, 68, 68, 0.5)' }}>
                      ✕ PAGO RECHAZADO
                    </span>
                  ) : (
                    <span className="badge" style={{ fontSize: '0.7rem', background: 'rgba(34, 197, 94, 0.15)', color: '#4ade80', border: '1px solid rgba(34, 197, 94, 0.4)' }}>
                      ✓ VÁLIDO PARA ACCESO
                    </span>
                  )}
                </div>
                <h3 style={{ fontFamily: 'var(--font-familia)', color: 'var(--color-texto)', fontSize: '1.2rem', margin: '0.25rem 0' }}>
                  {t.obra}
                </h3>
                <small style={{ color: 'var(--color-texto-suave)' }}>
                  {t.funcion || 'Función Principal'} · {t.sala || 'Sala Teatral'}
                </small>
              </div>

              <div style={{ textAlign: 'right' }}>
                <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--color-primario)', fontSize: '0.95rem' }}>
                  {t.ticket_id}
                </span>
              </div>
            </div>

            {/* Contenido del Ticket */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <div style={{ display: 'grid', gap: '0.4rem', fontSize: '0.85rem' }}>
                <div>
                  <span className="texto-suave">Fecha: </span>
                  <strong>{t.fecha_funcion ? String(t.fecha_funcion).split('T')[0] : 'Función'}</strong>
                  {t.hora_funcion && <span> · {t.hora_funcion.slice(0, 5)}</span>}
                </div>

                <div>
                  <span className="texto-suave">Asiento: </span>
                  <strong style={{ color: '#4ade80', fontSize: '1rem' }}>{t.asiento}</strong>
                </div>

                <div>
                  <span className="texto-suave">Pagado: </span>
                  <strong style={{ color: 'var(--color-primario)' }}>${t.precio_usd} USD</strong>
                  {t.precio_ves && (
                    <small style={{ color: 'var(--color-texto-muted)', marginLeft: '0.3rem' }}>
                      (Bs. {Number(t.precio_ves).toLocaleString('es-VE', { minimumFractionDigits: 2 })})
                    </small>
                  )}
                </div>

                <div>
                  <span className="texto-suave">Ref: </span>
                  <span style={{ fontFamily: 'monospace', fontSize: '0.8rem', color: 'var(--color-texto-suave)' }}>
                    {t.ref_pago}
                  </span>
                </div>
              </div>

              {/* QR Miniatura */}
              {qrsMap[t.ticket_id] && (
                <div
                  style={{
                    background: 'rgba(255,255,255,0.06)',
                    padding: '0.4rem',
                    borderRadius: 8,
                    cursor: 'pointer',
                    textAlign: 'center',
                  }}
                  onClick={() => verDetalleTicket(t)}
                  title="Haz clic para ampliar"
                >
                  <img src={qrsMap[t.ticket_id]} alt="QR" style={{ width: 85, height: 85, display: 'block', borderRadius: 4 }} />
                  <span style={{ fontSize: '0.65rem', color: 'var(--color-acento)' }}>Ampliar</span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem', gap: '0.5rem' }}>
              <button
                onClick={() => verDetalleTicket(t)}
                className="btn btn-secundario"
                style={{ fontSize: '0.8rem', padding: '0.4rem 0.8rem' }}
              >
                Ver Entrada Completa
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* MODAL DE ENTRADA COMPLETA / IMPRESIÓN */}
      <Modal
        isOpen={!!ticketSeleccionado}
        onClose={() => setTicketSeleccionado(null)}
        title="Boleto Oficial de Acceso"
        size="md"
      >
        {ticketSeleccionado && (
          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                background: 'var(--color-superficie)',
                border: '2px solid var(--color-primario)',
                borderRadius: '12px',
                padding: '1.5rem',
                marginBottom: '1.5rem',
              }}
            >
              <h2 style={{ fontFamily: 'var(--font-familia)', color: 'var(--color-primario)', margin: '0 0 0.5rem' }}>
                {ticketSeleccionado.obra}
              </h2>
              <p style={{ color: 'var(--color-texto-suave)', fontSize: '0.9rem', margin: '0 0 0.85rem' }}>
                {ticketSeleccionado.funcion} · {ticketSeleccionado.sala}
              </p>

              {/* Badge de estado oficial del boleto */}
              <div style={{ marginBottom: '1rem' }}>
                {ticketSeleccionado.utilizado || ticketSeleccionado.estado === 'canjeado' ? (
                  <span className="badge badge-admin" style={{ fontSize: '0.75rem', background: 'rgba(234, 179, 8, 0.2)', color: '#facc15', border: '1px solid rgba(234, 179, 8, 0.5)' }}>
                    CANJEADO (EXPIRADO)
                  </span>
                ) : ticketSeleccionado.estado === 'pendiente' ? (
                  <span className="badge" style={{ fontSize: '0.75rem', background: 'rgba(245, 158, 11, 0.18)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.5)' }}>
                    ⏳ PAGO EN REVISIÓN
                  </span>
                ) : ticketSeleccionado.estado === 'rechazado' ? (
                  <span className="badge" style={{ fontSize: '0.75rem', background: 'rgba(239, 68, 68, 0.18)', color: '#f87171', border: '1px solid rgba(239, 68, 68, 0.5)' }}>
                    ✕ PAGO RECHAZADO
                  </span>
                ) : (
                  <span className="badge" style={{ fontSize: '0.75rem', background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', border: '1px solid rgba(34, 197, 94, 0.45)' }}>
                    ✓ VÁLIDO PARA ACCESO (NO CANJEADO)
                  </span>
                )}
              </div>

              {ticketSeleccionado.estado === 'pendiente' && (
                <div style={{
                  background: 'rgba(245, 158, 11, 0.15)',
                  border: '1px solid rgba(245, 158, 11, 0.4)',
                  color: '#f59e0b',
                  padding: '0.65rem 0.9rem',
                  borderRadius: '8px',
                  fontSize: '0.82rem',
                  marginBottom: '1rem',
                  textAlign: 'center',
                }}>
                  ⏳ <strong>Pago pendiente de validación:</strong> La administración está verificando tu pago. Tu entrada quedará habilitada para el acceso en cuanto sea confirmada.
                </div>
              )}

              {ticketSeleccionado.estado === 'rechazado' && (
                <div style={{
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  color: '#f87171',
                  padding: '0.65rem 0.9rem',
                  borderRadius: '8px',
                  fontSize: '0.82rem',
                  marginBottom: '1rem',
                  textAlign: 'center',
                }}>
                  ✕ <strong>Pago rechazado:</strong> La referencia de pago reportada no pudo ser confirmada por administración.
                </div>
              )}

              {(ticketSeleccionado.utilizado || ticketSeleccionado.estado === 'canjeado') && (
                <div style={{
                  background: 'rgba(234, 179, 8, 0.15)',
                  border: '1px solid rgba(234, 179, 8, 0.4)',
                  color: '#facc15',
                  padding: '0.65rem 0.9rem',
                  borderRadius: '8px',
                  fontSize: '0.82rem',
                  marginBottom: '1rem',
                  textAlign: 'center',
                }}>
                  🎟️ <strong>Boleto canjeado (expirado):</strong> Este boleto ya fue utilizado para ingresar al teatro.
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'center', margin: '1rem 0' }}>
                {qrModalUrl && (
                  <div style={{ background: '#f5e6c8', padding: '0.75rem', borderRadius: 8 }}>
                    <img src={qrModalUrl} alt="QR de acceso" style={{ width: 180, height: 180, display: 'block' }} />
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gap: '0.4rem', fontSize: '0.9rem', textAlign: 'left', background: 'var(--panel-alt, rgba(255,255,255,0.03))', padding: '0.85rem', borderRadius: 8 }}>
                <div>
                  <span className="texto-suave">Estado: </span>
                  <strong style={{
                    color: (ticketSeleccionado.utilizado || ticketSeleccionado.estado === 'canjeado')
                      ? '#eab308'
                      : ticketSeleccionado.estado === 'pendiente'
                      ? '#f59e0b'
                      : ticketSeleccionado.estado === 'rechazado'
                      ? '#ef4444'
                      : '#22c55e',
                  }}>
                    {(ticketSeleccionado.utilizado || ticketSeleccionado.estado === 'canjeado')
                      ? 'CANJEADO (EXPIRADO)'
                      : ticketSeleccionado.estado === 'pendiente'
                      ? 'PAGO EN REVISIÓN'
                      : ticketSeleccionado.estado === 'rechazado'
                      ? 'PAGO RECHAZADO'
                      : 'VÁLIDO (NO CANJEADO)'}
                  </strong>
                </div>
                <div><span className="texto-suave">Titular: </span><strong>{ticketSeleccionado.nombre_cliente}</strong></div>
                <div><span className="texto-suave">Boleto Nº: </span><strong style={{ fontFamily: 'monospace', color: 'var(--color-acento)' }}>{ticketSeleccionado.ticket_id}</strong></div>
                <div><span className="texto-suave">Fecha y Hora: </span><strong>{ticketSeleccionado.fecha_funcion ? String(ticketSeleccionado.fecha_funcion).split('T')[0] : ''} {ticketSeleccionado.hora_funcion ? `· ⏰ ${ticketSeleccionado.hora_funcion.slice(0, 5)}` : ''}</strong></div>
                <div><span className="texto-suave">Asiento Asignado: </span><strong style={{ color: '#4ade80', fontSize: '1.1rem' }}>🪑 {ticketSeleccionado.asiento}</strong></div>
                <div><span className="texto-suave">Referencia de Pago: </span><span style={{ fontFamily: 'monospace' }}>{ticketSeleccionado.ref_pago}</span></div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <button onClick={() => imprimirBoleto(ticketSeleccionado)} className="btn btn-primario">
                🖨️ Imprimir / Guardar PDF
              </button>
              <button onClick={() => setTicketSeleccionado(null)} className="btn btn-secundario">
                Cerrar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
