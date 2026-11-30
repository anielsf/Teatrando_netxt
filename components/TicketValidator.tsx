'use client';

import { useState, useRef, useEffect, useCallback } from 'react';

interface TicketValidatorProps {
  userRole?: string;
  userName?: string;
  onTicketValidado?: () => void;
}

// Estado en vivo de un ticket o lectura consultada en la DB
interface TicketLive {
  ticket_id: string;
  obra?: string;
  asiento?: string;
  nombre_cliente?: string;
  estado?: string;
  utilizado?: boolean;
  fecha_utilizacion?: string;
  validado_por?: string;
  precio_usd?: number;
  fecha_funcion?: string;
  hora_funcion?: string;
  origen?: 'qr' | 'manual';
  resultadoTipo?: 'canjeado' | 'membresia' | 'duplicado' | 'invalido';
  detalleExtra?: string;
}

export function TicketValidator({ userRole, userName, onTicketValidado }: TicketValidatorProps) {
  const [codigoInput, setCodigoInput] = useState('');
  const [validando, setValidando] = useState(false);
  const [resultado, setResultado] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [historialValidaciones, setHistorialValidaciones] = useState<TicketLive[]>([]);
  const [ticketsVivos, setTicketsVivos] = useState<Record<string, TicketLive>>({});
  const [escaneando, setEscaneando] = useState(false);
  const [errorCamara, setErrorCamara] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Polling en tiempo real de los tickets validados ──────────────
  const actualizarTicketsVivos = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    try {
      const res = await fetch(`/api/tickets/estado?ids=${ids.join(',')}`);
      if (!res.ok) return;
      const data: TicketLive[] = await res.json();
      setTicketsVivos((prev) => {
        const next = { ...prev };
        data.forEach((t) => { next[t.ticket_id] = t; });
        return next;
      });
    } catch {
      // silencioso — no interrumpir la UI por fallos de polling
    }
  }, []);

  // Cargar últimos boletos validados de la DB al iniciar
  useEffect(() => {
    fetch('/api/tickets/estado?recientes=true')
      .then((res) => (res.ok ? res.json() : []))
      .then((rows: TicketLive[]) => {
        if (Array.isArray(rows) && rows.length > 0) {
          setHistorialValidaciones(
            rows.map((r) => ({ ...r, resultadoTipo: 'canjeado' }))
          );
        }
      })
      .catch(() => {});
  }, []);

  // Iniciar polling cada 4 s cuando hay tickets reales en el historial
  useEffect(() => {
    const ids = historialValidaciones
      .filter((t) => t.resultadoTipo === 'canjeado' || t.resultadoTipo === 'duplicado' || !t.resultadoTipo)
      .map((t) => t.ticket_id)
      .filter(Boolean);
    if (ids.length === 0) return;

    actualizarTicketsVivos(ids); // primera carga inmediata

    pollingRef.current = setInterval(() => {
      actualizarTicketsVivos(ids);
    }, 4000);

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [historialValidaciones, actualizarTicketsVivos]);

  const detenerCamara = () => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setEscaneando(false);
  };

  useEffect(() => {
    return () => detenerCamara();
  }, []);

  const iniciarEscaneoQR = async () => {
    setErrorCamara(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorCamara('Tu navegador no permite acceso a la cámara. Usa HTTPS o ingresa el código manualmente.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setEscaneando(true);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);

      const BarcodeDetectorCtor = (window as any).BarcodeDetector;
      if (!BarcodeDetectorCtor) {
        setErrorCamara('Escaneo automático por cámara no soportado en este navegador (usa Chrome/Edge o ingresa el código manualmente).');
        return;
      }

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      scanTimerRef.current = setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const barcodes = await detector.detect(videoRef.current);
          if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
            const valorQR = barcodes[0].rawValue;
            detenerCamara();
            setCodigoInput(valorQR);
            procesarValidacion(valorQR, 'qr');
          }
        } catch {
          // ignorar frame fallido
        }
      }, 350);
    } catch (err: any) {
      setErrorCamara('No se pudo acceder a la cámara: ' + (err?.message || 'permiso denegado'));
      detenerCamara();
    }
  };

  const procesarValidacion = async (codigo: string, origen: 'qr' | 'manual' = 'manual') => {
    const limpio = codigo.trim();
    if (!limpio) return;

    setValidando(true);
    setError(null);
    setResultado(null);

    // Extraer identificador si viene en JSON
    let ticketId = limpio;
    if (limpio.startsWith('{') && limpio.endsWith('}')) {
      try {
        const parsed = JSON.parse(limpio);
        ticketId = parsed.ticket || parsed.ticket_id || parsed.ticketId || limpio;
      } catch {
        // continuar con texto plano
      }
    }

    const agregarAlHistorial = (item: TicketLive) => {
      setHistorialValidaciones((prev) => [item, ...prev.slice(0, 19)]);
    };

    try {
      const res = await fetch('/api/tickets/validar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket_id: ticketId }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.yaUtilizado) {
          setResultado({ yaUtilizado: true, ...data });
          agregarAlHistorial({
            ticket_id: data.ticket?.ticket_id || ticketId.toUpperCase(),
            obra: data.ticket?.obra || data.suscripcion?.plan || 'Registro ya canjeado',
            asiento: data.ticket?.asiento,
            nombre_cliente: data.ticket?.nombre_cliente || data.suscripcion?.usuario,
            fecha_utilizacion: data.ticket?.fecha_utilizacion || new Date().toISOString(),
            validado_por: data.ticket?.validado_por,
            utilizado: true,
            origen,
            resultadoTipo: 'duplicado',
            detalleExtra: data.mensaje || 'Ya utilizado / expirado',
          });
        } else {
          const msgError = data.error || 'No se pudo validar el boleto.';
          setError(msgError);
          agregarAlHistorial({
            ticket_id: ticketId.toUpperCase(),
            obra: 'Código no válido',
            nombre_cliente: msgError,
            fecha_utilizacion: new Date().toISOString(),
            origen,
            resultadoTipo: 'invalido',
          });
        }
      } else if (data.esSuscripcion) {
        setResultado({ success: true, ...data });
        agregarAlHistorial({
          ticket_id: String(data.suscripcion?.id || ticketId).toUpperCase(),
          obra: `Membresía: ${data.suscripcion?.plan || 'VIP'}`,
          nombre_cliente: data.suscripcion?.usuario || data.suscripcion?.email,
          fecha_utilizacion: new Date().toISOString(),
          validado_por: userName,
          origen,
          resultadoTipo: 'membresia',
        });
        setCodigoInput('');
        if (onTicketValidado) onTicketValidado();
      } else {
        setResultado({ success: true, ...data });
        agregarAlHistorial({
          ...(data.ticket || { ticket_id: ticketId.toUpperCase() }),
          fecha_utilizacion: data.ticket?.fecha_utilizacion || new Date().toISOString(),
          validado_por: data.ticket?.validado_por || userName,
          utilizado: true,
          origen,
          resultadoTipo: 'canjeado',
        });
        setCodigoInput('');
        if (onTicketValidado) onTicketValidado();
      }
    } catch (err: any) {
      const msg = 'Error al conectar con el servidor: ' + err.message;
      setError(msg);
      agregarAlHistorial({
        ticket_id: ticketId.toUpperCase(),
        obra: 'Error de conexión',
        nombre_cliente: err.message,
        fecha_utilizacion: new Date().toISOString(),
        origen,
        resultadoTipo: 'invalido',
      });
    } finally {
      setValidando(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    procesarValidacion(codigoInput, 'manual');
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
      {/* Panel Principal de Validación */}
      <div className="card" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
          <span style={{ fontSize: '1.4rem' }}></span>
          <h2 style={{ fontFamily: 'var(--font-familia)', color: 'var(--color-primario)', margin: 0 }}>
            Validación y Canje en Taquilla
          </h2>
        </div>
        <p style={{ color: 'var(--color-texto-suave)', fontSize: '0.88rem', marginBottom: '1.5rem' }}>
          Ingresa el código del boleto (e.g. <code>TCK-M1A2B3C</code>), carnet de membresía (e.g. <code>SUB-12</code>), correo del suscriptor o lee el código QR con el escáner de taquilla.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div>
            <label style={{ fontSize: '0.8rem', color: 'var(--color-texto-muted)', display: 'block', marginBottom: '0.35rem' }}>
              CÓDIGO DE BOLETO, MEMBRESÍA O LECTURA QR
            </label>
            <input
              type="text"
              className="input"
              placeholder="Ej: TCK-M1N2O3P, SUB-12 o email del suscriptor"
              value={codigoInput}
              onChange={(e) => setCodigoInput(e.target.value)}
              autoFocus
              style={{
                fontFamily: 'monospace',
                fontSize: '1.05rem',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              type="submit"
              className="btn btn-primario"
              disabled={validando || !codigoInput.trim()}
              style={{ flex: 1, justifyContent: 'center', padding: '0.75rem', fontSize: '0.95rem' }}
            >
              {validando ? 'Verificando en Base de Datos...' : 'Validar Entrada o Membresía'}
            </button>
            <button
              type="button"
              className={`btn ${escaneando ? 'btn-peligro' : 'btn-secundario'}`}
              onClick={escaneando ? detenerCamara : iniciarEscaneoQR}
              style={{ justifyContent: 'center', padding: '0.75rem 1rem', fontSize: '0.9rem' }}
            >
              {escaneando ? 'Detener Cámara' : '📷 Escanear QR'}
            </button>
          </div>
        </form>

        {/* Visor de Cámara QR */}
        {escaneando && (
          <div style={{ marginTop: '1rem', borderRadius: 'var(--border-radius)', overflow: 'hidden', border: '2px solid var(--color-primario)', position: 'relative', background: '#000' }}>
            <video
              ref={videoRef}
              playsInline
              muted
              style={{ width: '100%', maxHeight: 280, objectFit: 'cover', display: 'block' }}
            />
            <div style={{ padding: '0.45rem 0.75rem', fontSize: '0.78rem', textAlign: 'center', color: 'var(--color-texto-suave)', background: 'rgba(0,0,0,0.65)' }}>
              Apunta la cámara al código QR del boleto o carnet...
            </div>
          </div>
        )}

        {errorCamara && (
          <div style={{ marginTop: '0.85rem', padding: '0.7rem 0.9rem', borderRadius: 'var(--border-radius)', background: 'rgba(234, 179, 8, 0.12)', border: '1px solid rgba(234, 179, 8, 0.4)', color: '#fef08a', fontSize: '0.82rem' }}>
            ⚠️ {errorCamara}
          </div>
        )}

        {/* Mensaje de Error */}
        {error && (
          <div
            style={{
              marginTop: '1.25rem',
              padding: '0.85rem 1rem',
              background: 'rgba(139, 26, 46, 0.25)',
              border: '1px solid rgba(139, 26, 46, 0.6)',
              borderRadius: 'var(--border-radius)',
              color: '#ff8099',
              fontSize: '0.9rem',
            }}
          >
            <strong>❌ Error:</strong> {error}
          </div>
        )}

        {/* Boleto o Membresía Ya Canjeada / Expirada */}
        {resultado?.yaUtilizado && (
          <div
            style={{
              marginTop: '1.25rem',
              padding: '1rem',
              background: 'rgba(234, 179, 8, 0.15)',
              border: '1px solid #eab308',
              borderRadius: 'var(--border-radius)',
              color: '#fef08a',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <span style={{ fontSize: '1.3rem' }}>🚫</span>
              <strong style={{ color: '#facc15', fontSize: '1rem' }}>
                {resultado.suscripcion ? '¡MEMBRESÍA EXPIRADA O CANJES AGOTADOS!' : '¡BOLETO YA CANJEADO!'}
              </strong>
            </div>
            <p style={{ fontSize: '0.88rem', margin: '0 0 0.5rem', color: 'var(--color-texto-suave)' }}>
              {resultado.mensaje || 'Acceso denegado.'}
            </p>
            {resultado.ticket && (
              <div style={{ fontSize: '0.82rem', background: 'rgba(0,0,0,0.3)', padding: '0.5rem 0.75rem', borderRadius: '4px' }}>
                <div><strong>Obra:</strong> {resultado.ticket.obra}</div>
                <div><strong>Asiento:</strong> {resultado.ticket.asiento}</div>
                <div><strong>Titular:</strong> {resultado.ticket.nombre_cliente}</div>
                <div><strong>Canjeado el:</strong> {new Date(resultado.ticket.fecha_utilizacion).toLocaleString('es-VE')}</div>
                {resultado.ticket.validado_por && <div><strong>Validado por:</strong> {resultado.ticket.validado_por}</div>}
              </div>
            )}
            {resultado.suscripcion && (
              <div style={{ fontSize: '0.82rem', background: 'rgba(0,0,0,0.3)', padding: '0.5rem 0.75rem', borderRadius: '4px' }}>
                <div><strong>Plan:</strong> {resultado.suscripcion.plan}</div>
                <div><strong>Titular:</strong> {resultado.suscripcion.usuario}</div>
                {resultado.suscripcion.fecha_fin && (
                  <div><strong>Vencimiento:</strong> {new Date(resultado.suscripcion.fecha_fin).toLocaleDateString('es-VE')}</div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Éxito - Membresía VIP Autorizada */}
        {resultado?.success && resultado?.esSuscripcion && (
          <div
            style={{
              marginTop: '1.25rem',
              padding: '1.25rem',
              background: 'rgba(34, 197, 94, 0.12)',
              border: '1px solid #22c55e',
              borderRadius: 'var(--border-radius)',
              color: '#86efac',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <span style={{ fontSize: '1.4rem' }}>🌟</span>
              <strong style={{ color: '#4ade80', fontSize: '1.1rem' }}>MEMBRESÍA VIP VÁLIDA — ACCESO PERMITIDO</strong>
            </div>
            <div style={{ fontSize: '0.9rem', display: 'grid', gap: '0.35rem', marginTop: '0.75rem', color: 'var(--color-texto)' }}>
              <div><strong>Carnet / ID:</strong> <span style={{ fontFamily: 'monospace', color: 'var(--color-primario)' }}>{resultado.suscripcion.id}</span></div>
              <div><strong>Plan Activo:</strong> <strong style={{ color: 'var(--color-acento)' }}>{resultado.suscripcion.plan}</strong></div>
              <div><strong>Suscriptor:</strong> {resultado.suscripcion.usuario} ({resultado.suscripcion.email})</div>
              {resultado.suscripcion.fecha_fin && (
                <div><strong>Vigencia:</strong> Válida hasta {new Date(resultado.suscripcion.fecha_fin).toLocaleDateString('es-VE')}</div>
              )}
              {resultado.suscripcion.entradas_restantes !== null && resultado.suscripcion.entradas_restantes !== undefined && (
                <div><strong>Canjes Restantes:</strong> <span style={{ color: '#4ade80', fontWeight: 'bold' }}>{resultado.suscripcion.entradas_restantes} entradas</span> en este período</div>
              )}
            </div>
          </div>
        )}

        {/* Éxito - Entrada de Boleto Autorizada */}
        {resultado?.success && !resultado?.esSuscripcion && (
          <div
            style={{
              marginTop: '1.25rem',
              padding: '1.25rem',
              background: 'rgba(34, 197, 94, 0.12)',
              border: '1px solid #22c55e',
              borderRadius: 'var(--border-radius)',
              color: '#86efac',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <span style={{ fontSize: '1.4rem' }}>✅</span>
              <strong style={{ color: '#4ade80', fontSize: '1.1rem' }}>ENTRADA VÁLIDA — ACCESO PERMITIDO (BOLETO CANJEADO)</strong>
            </div>
            <div style={{ fontSize: '0.9rem', display: 'grid', gap: '0.35rem', marginTop: '0.75rem', color: 'var(--color-texto)' }}>
              <div><strong>Boleto:</strong> <span style={{ fontFamily: 'monospace', color: 'var(--color-primario)' }}>{resultado.ticket.ticket_id}</span></div>
              <div><strong>Obra:</strong> {resultado.ticket.obra}</div>
              <div><strong>Sala:</strong> {resultado.ticket.sala || 'Sala Principal'} | <strong>Butaca:</strong> <span style={{ color: '#4ade80', fontWeight: 'bold' }}>{resultado.ticket.asiento}</span></div>
              <div><strong>Función:</strong> {resultado.ticket.fecha_funcion} - {resultado.ticket.hora_funcion || '19:00'}</div>
              <div><strong>Espectador:</strong> {resultado.ticket.nombre_cliente}</div>
              <div><strong>Comprobante:</strong> {resultado.ticket.ref_pago}</div>
            </div>
          </div>
        )}
      </div>

      {/* Historial Reciente de la Sesión en Puerta */}
      <div className="card" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
          <h3 style={{ fontFamily: 'var(--font-familia)', color: 'var(--color-primario)', margin: 0 }}>
            Últimos Boletos Validados
          </h3>
          {historialValidaciones.length > 0 && (
            <span style={{ fontSize: '0.72rem', color: 'var(--color-texto-muted)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e', display: 'inline-block', animation: 'spin 2s linear infinite' }} />
              Actualizando en vivo
            </span>
          )}
        </div>
        <p style={{ color: 'var(--color-texto-suave)', fontSize: '0.85rem', marginBottom: '1rem' }}>
          Registro en tiempo real de entradas canjeadas durante esta sesión.
        </p>

        {historialValidaciones.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--color-texto-muted)', fontSize: '0.88rem' }}>
            Aún no se han escaneado boletos en esta sesión.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: 380, overflowY: 'auto' }}>
            {historialValidaciones.map((t, idx) => {
              const vivo = (t.resultadoTipo === 'canjeado' || t.resultadoTipo === 'duplicado' || !t.resultadoTipo)
                ? (ticketsVivos[t.ticket_id] || t)
                : t;

              const tipo = t.resultadoTipo || (vivo.utilizado || vivo.estado === 'canjeado' ? 'canjeado' : 'canjeado');

              const badgeStyle =
                tipo === 'membresia'
                  ? { bg: 'rgba(251,191,36,0.16)', color: '#fbbf24', border: 'rgba(251,191,36,0.45)', label: '★ MEMBRESÍA' }
                  : tipo === 'duplicado'
                  ? { bg: 'rgba(234,179,8,0.16)', color: '#facc15', border: 'rgba(234,179,8,0.45)', label: '⚠ YA CANJEADO' }
                  : tipo === 'invalido'
                  ? { bg: 'rgba(239,68,68,0.16)', color: '#f87171', border: 'rgba(239,68,68,0.45)', label: '✕ INVÁLIDO' }
                  : { bg: 'rgba(34,197,94,0.15)', color: '#4ade80', border: 'rgba(34,197,94,0.4)', label: '✓ CANJEADO' };

              return (
                <div
                  key={`${t.ticket_id}-${idx}`}
                  style={{
                    background: 'var(--panel-alt, rgba(255, 255, 255, 0.03))',
                    border: `1px solid ${badgeStyle.border}`,
                    borderRadius: 'var(--border-radius)',
                    padding: '0.65rem 0.85rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.75rem',
                    transition: 'border-color 0.3s ease',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--color-texto)', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span>{vivo.obra || t.obra || 'Entrada'}</span>
                      {t.origen && (
                        <span style={{ fontSize: '0.68rem', padding: '0.1rem 0.35rem', borderRadius: 4, background: 'rgba(255,255,255,0.06)', color: 'var(--color-texto-muted)' }}>
                          {t.origen === 'qr' ? '📷 QR' : '⌨️ Manual'}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--color-texto-muted)' }}>
                      {vivo.asiento ? <>Asiento <strong>{vivo.asiento}</strong> • </> : null}
                      {vivo.nombre_cliente || t.nombre_cliente || 'Sin titular'}
                    </div>
                    {vivo.fecha_utilizacion && (
                      <div style={{ fontSize: '0.72rem', color: 'var(--color-texto-muted)', marginTop: '0.15rem' }}>
                        {new Date(vivo.fecha_utilizacion).toLocaleTimeString('es-VE')}
                        {vivo.validado_por && ` · por ${vivo.validado_por}`}
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <span
                      className="badge"
                      style={{
                        fontSize: '0.7rem',
                        background: badgeStyle.bg,
                        color: badgeStyle.color,
                        border: `1px solid ${badgeStyle.border}`,
                      }}
                    >
                      {badgeStyle.label}
                    </span>
                    <div style={{ fontSize: '0.72rem', color: 'var(--color-primario)', marginTop: '0.2rem', fontFamily: 'monospace' }}>
                      {t.ticket_id}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
