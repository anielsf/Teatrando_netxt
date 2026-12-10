/**
 * API Route: /api/webhooks/pagolink
 * POST: Receptor de eventos oficial de PagoLink (payment.completed, payment.failed)
 *
 * Flujo Robusto:
 * 1. Responde 200 de inmediato a PagoLink para evitar reintentos.
 * 2. Verifica deduplicación por session_id.
 * 3. Actualiza el estado en public.pagos_pagolink.
 * 4. Si el pago fue aprobado ('payment.completed'):
 *    - Inserta el boleto en public.tickets con estado 'valido'.
 *    - El ticket queda visible de por vida en /cuenta con su código QR.
 */
import crypto from 'crypto';
import { query } from '@/lib/db';
import { logger } from '@/lib/logger';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { obtenerTasaBCV } from '@/lib/tasaBcv';

function compararSeguro(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function verificarFirmaWebhook(rawBody: string, req: Request): boolean {
  const webhookSecret = process.env.PAGOLINK_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) return true; // Si no está configurado aún, se valida contra sesión existente en BD

  const paymentSig = req.headers.get('x-payment-signature')?.trim() || '';
  const pagolinkSig =
    req.headers.get('x-pagolink-signature')?.trim() ||
    req.headers.get('x-webhook-signature')?.trim() ||
    req.headers.get('pagolink-signature')?.trim() ||
    req.headers.get('x-signature')?.trim() ||
    req.headers.get('signature')?.trim() ||
    '';
  const pagolinkTs = req.headers.get('x-pagolink-timestamp')?.trim() || '';

  if (!paymentSig && !pagolinkSig) return false;

  const secrets = [webhookSecret];
  if (webhookSecret.startsWith('whsec_')) {
    secrets.push(webhookSecret.slice(6));
  }

  // 1. Verificar X-Payment-Signature (HMAC-SHA256 directo de rawBody)
  if (paymentSig) {
    const cleanPaySig = paymentSig.replace(/^sha256=/i, '').trim();
    for (const sec of secrets) {
      const expectedHex = crypto.createHmac('sha256', sec).update(rawBody, 'utf8').digest('hex');
      const expectedB64 = crypto.createHmac('sha256', sec).update(rawBody, 'utf8').digest('base64');
      if (compararSeguro(cleanPaySig.toLowerCase(), expectedHex.toLowerCase()) || compararSeguro(cleanPaySig, expectedB64)) {
        return true;
      }
    }
  }

  // 2. Verificar X-Pagolink-Signature (v2: con X-Pagolink-Timestamp + rawBody, o formato t=...,v1=...)
  if (pagolinkSig) {
    let cleanSig = pagolinkSig;
    let timestampPrefix = pagolinkTs ? `${pagolinkTs}.` : '';
    if (cleanSig.includes('v1=')) {
      const parts = Object.fromEntries(
        cleanSig.split(',').map((p) => {
          const [k, ...rest] = p.trim().split('=');
          return [k, rest.join('=')];
        })
      );
      cleanSig = parts.v1 || '';
      if (parts.t) timestampPrefix = `${parts.t}.`;
    } else {
      cleanSig = cleanSig.replace(/^sha256=/i, '').trim();
    }

    const payloads = timestampPrefix ? [`${timestampPrefix}${rawBody}`, rawBody] : [rawBody];
    for (const payload of payloads) {
      for (const sec of secrets) {
        const expectedHex = crypto.createHmac('sha256', sec).update(payload, 'utf8').digest('hex');
        const expectedB64 = crypto.createHmac('sha256', sec).update(payload, 'utf8').digest('base64');
        if (compararSeguro(cleanSig.toLowerCase(), expectedHex.toLowerCase()) || compararSeguro(cleanSig, expectedB64)) {
          return true;
        }
      }
    }
  }

  return false;
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();

    if (!verificarFirmaWebhook(rawBody, req)) {
      const sec = process.env.PAGOLINK_WEBHOOK_SECRET?.trim() || '';
      logger.warn('Webhook de PagoLink rechazado: firma inválida o ausente.', {
        secretPrefix: sec.slice(0, 6),
        secretLen: sec.length,
        paymentSigLen: req.headers.get('x-payment-signature')?.length || 0,
        pagolinkSigLen: req.headers.get('x-pagolink-signature')?.length || 0,
        hasTimestamp: Boolean(req.headers.get('x-pagolink-timestamp')),
      });
      return Response.json({ error: 'Firma de webhook inválida.' }, { status: 401 });
    }

    let event: Record<string, any>;

    try {
      event = JSON.parse(rawBody);
    } catch {
      return Response.json({ error: 'Cuerpo no es un JSON válido.' }, { status: 400 });
    }

    const eventType = event.event || event.type;
    const data = event.data || {};

    logger.info('Webhook de PagoLink recibido', {
      event: eventType,
      id: event.id,
      sessionId: data.sessionId || data.id,
    });

    // 1. Manejo de ping de prueba desde la consola de PagoLink
    if (eventType === 'webhook.test') {
      return Response.json({ received: true, test: true });
    }

    const sessionId = data.publicId || data.sessionId || data.session_id || data.id;
    if (!sessionId) {
      return Response.json({ received: true, warning: 'Sin sessionId' });
    }

    const supabase = createSupabaseAdminClient();

    // 2. Obtener el registro previo en pagos_pagolink
    const { data: pagoExistente } = await supabase
      .from('pagos_pagolink')
      .select('*')
      .eq('session_id', sessionId)
      .maybeSingle();

    if (!process.env.PAGOLINK_WEBHOOK_SECRET?.trim() && !pagoExistente) {
      logger.warn('Webhook de PagoLink rechazado: sesión inexistente y sin PAGOLINK_WEBHOOK_SECRET.', { sessionId });
      return Response.json({ error: 'Sesión de pago no reconocida.' }, { status: 403 });
    }

    const metadata = data.metadata || pagoExistente?.metadata || {};
    const idObra = metadata.id_obra || pagoExistente?.id_obra;
    const asiento = metadata.asiento || pagoExistente?.asiento;
    const fechaFuncion = metadata.fecha_funcion || pagoExistente?.fecha_funcion;
    const usuarioId = metadata.usuario_id || pagoExistente?.usuario_id;
    const metodoUsado = data.paymentMethod || data.method || 'pagolink';
    const referenciaBancaria = data.reference || data.bankReference || data.number || sessionId;

    // 3. Procesar evento de pago completado exitosamente
    if (eventType === 'payment.completed' || data.status === 'paid' || data.status === 'completed') {
      const now = new Date();
      const ticketId = pagoExistente?.ticket_id || `TCK-${now.getTime().toString(36).toUpperCase()}`;

      // Resolver tasa BCV y monto en Bolívares de forma confiable
      let tasaBcvFinal = Number(
        (Number(data.payment?.rate) > 1 && data.payment.rate) ||
        (Number(data.exchangeRate) > 1 && data.exchangeRate) ||
        (Number(metadata.tasa_bcv) > 1 && metadata.tasa_bcv) ||
        (Number(pagoExistente?.tasa_bcv) > 1 && pagoExistente?.tasa_bcv) ||
        0
      );

      if (!Number.isFinite(tasaBcvFinal) || tasaBcvFinal <= 1) {
        try {
          const tasaRes = await obtenerTasaBCV();
          if (tasaRes.ok && Number(tasaRes.tasa) > 1) {
            tasaBcvFinal = Number(tasaRes.tasa);
          }
        } catch {
          // continuar con fallback
        }
      }
      if (!Number.isFinite(tasaBcvFinal) || tasaBcvFinal <= 0) {
        tasaBcvFinal = 1;
      }

      const montoUsdBase = Number(data.amount || metadata.precio_usd || pagoExistente?.monto_usd || 15);
      const montoVesDirecto = Number(data.payment?.amount || data.amountVes || metadata.monto_ves || pagoExistente?.monto_ves || 0);
      const montoVesFinal =
        montoVesDirecto > 0 && (tasaBcvFinal <= 1 || montoVesDirecto !== montoUsdBase)
          ? Math.round(montoVesDirecto * 100) / 100
          : Math.round(montoUsdBase * tasaBcvFinal * 100) / 100;

      // A. Guardar o actualizar registro en pagos_pagolink (Upsert garantizado)
      const { error: errUpsert } = await supabase
        .from('pagos_pagolink')
        .upsert(
          {
            session_id: sessionId,
            numero_cobro: String(data.number || pagoExistente?.numero_cobro || ''),
            ticket_id: ticketId,
            id_obra: idObra || null,
            usuario_id: usuarioId || null,
            asiento: asiento || 'A1',
            fecha_funcion: fechaFuncion || now.toISOString().split('T')[0],
            monto_usd: montoUsdBase,
            tasa_bcv: tasaBcvFinal,
            monto_ves: montoVesFinal,
            estado: 'pagado',
            metodo_usado: metodoUsado,
            referencia_bancaria: String(referenciaBancaria),
            customer_nombre: data.payer?.name || pagoExistente?.customer_nombre || 'Espectador',
            customer_email: data.payer?.email || pagoExistente?.customer_email || null,
            ambiente: data.environment || pagoExistente?.ambiente || 'test',
            actualizado_en: now.toISOString(),
            metadata: { ...pagoExistente?.metadata, webhook_data: data },
          },
          { onConflict: 'session_id' }
        );
      if (errUpsert) {
        logger.error('Error en upsert de pagos_pagolink en webhook', {
          message: errUpsert.message,
          code: errUpsert.code,
          details: errUpsert.details,
        });
      }

      // B. Verificar si el ticket ya existe para evitar duplicados
      const existingTicket = await query(
        `SELECT ticket_id FROM public.tickets WHERE ticket_id = $1 OR ref_pago = $2`,
        [ticketId, sessionId]
      );

      if (existingTicket.length === 0 && idObra && asiento) {
        // C. Obtener datos de la obra para el boleto
        const { data: obraDB } = await supabase
          .from('carteleras')
          .select('titulo, obra, funcion, sala, precio_usd, hora')
          .eq('id', idObra)
          .maybeSingle();

        const nombreObra = obraDB?.titulo || obraDB?.obra || 'Obra Teatrando';
        const funcion = obraDB?.funcion || 'Función Principal';
        const sala = obraDB?.sala || 'Sala Principal';
        const horaFuncion = obraDB?.hora || '19:00';
        const precioUsd = Number(obraDB?.precio_usd || montoUsdBase);
        const precioVes =
          montoVesDirecto > 0 && (tasaBcvFinal <= 1 || montoVesDirecto !== precioUsd)
            ? Math.round(montoVesDirecto * 100) / 100
            : Math.round(precioUsd * tasaBcvFinal * 100) / 100;
        const clienteNombre = data.payer?.name || pagoExistente?.customer_nombre || 'Aniel Soler';
        const clienteEmail = data.payer?.email || pagoExistente?.customer_email || '';
        const clienteTelefono = data.payer?.phone || pagoExistente?.customer_phone || null;
        const fechaFuncionFinal = fechaFuncion || now.toISOString().split('T')[0];
        const fechaEmision = now.toISOString().split('T')[0];
        const horaEmision = now.toTimeString().split(' ')[0];

        // D. Insertar el boleto oficial con TODOS los campos poblados
        await query(
          `INSERT INTO public.tickets
            (ticket_id, id_usuario, usuario_uuid, id_obra, id_cartelera,
             nombre_cliente, email_cliente, telefono_cliente,
             obra, funcion, sala, asiento,
             fecha_funcion, hora_funcion, fecha_emision, hora_emision,
             precio_usd, precio_ves, precio_unitario, precio_total, total_usd,
             cantidad, tasa_bcv, metodo_pago, ref_pago, referencia_pago,
             estado, utilizado, usado, created_at, updated_at)
           VALUES
            ($1, $2, $3, $4, $5,
             $6, $7, $8,
             $9, $10, $11, $12,
             $13, $14, $15, $16,
             $17, $18, $19, $20, $21,
             $22, $23, $24, $25, $26,
             $27, $28, $29, NOW(), NOW())`,
          [
            ticketId,
            usuarioId || null,
            usuarioId || null,
            idObra,
            idObra,
            clienteNombre,
            clienteEmail,
            clienteTelefono,
            nombreObra,
            funcion,
            sala,
            asiento,
            fechaFuncionFinal,
            horaFuncion,
            fechaEmision,
            horaEmision,
            precioUsd,
            precioVes,
            precioUsd,
            precioUsd,
            precioUsd,
            1,
            tasaBcvFinal,
            metodoUsado,
            `PL-${referenciaBancaria}`,
            `PL-${referenciaBancaria}`,
            'valido',
            false,
            false,
          ]
        );

        try {
          await query(
            `UPDATE public.carteleras SET butacas_disponibles = GREATEST(0, COALESCE(butacas_disponibles, 80) - 1) WHERE id = $1`,
            [idObra]
          );
        } catch {
          // Fail-open
        }

        logger.info('Boleto emitido exitosamente con datos completos por Webhook de PagoLink', {
          ticketId,
          sessionId,
          asiento,
          usuarioId,
        });
      }
    } else if (eventType === 'payment.failed') {
      await supabase
        .from('pagos_pagolink')
        .update({
          estado: 'fallido',
          actualizado_en: new Date().toISOString(),
          metadata: { ...pagoExistente?.metadata, webhook_data: data },
        })
        .eq('session_id', sessionId);
    }

    return Response.json({ received: true });
  } catch (error: any) {
    logger.error('Error procesando webhook de PagoLink', { message: error.message });
    // Retornamos 200 con acuse para no trabar la cola de reintentos del webhook
    return Response.json({ received: true, error: error.message });
  }
}
