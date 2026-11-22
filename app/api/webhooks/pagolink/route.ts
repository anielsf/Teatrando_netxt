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
import { query } from '@/lib/db';
import { logger } from '@/lib/logger';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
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

    const sessionId = data.sessionId || data.id;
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

      // A. Actualizar estado del pago en pagos_pagolink
      await supabase
        .from('pagos_pagolink')
        .update({
          estado: 'pagado',
          ticket_id: ticketId,
          metodo_usado: metodoUsado,
          referencia_bancaria: String(referenciaBancaria),
          actualizado_en: now.toISOString(),
          metadata: { ...pagoExistente?.metadata, webhook_data: data },
        })
        .eq('session_id', sessionId);

      // B. Verificar si el ticket ya existe para evitar duplicados
      const existingTicket = await query(
        `SELECT ticket_id FROM public.tickets WHERE ticket_id = $1 OR ref_pago = $2`,
        [ticketId, sessionId]
      );

      if (existingTicket.length === 0 && idObra && asiento) {
        // C. Obtener datos de la obra para el boleto
        const { data: obraDB } = await supabase
          .from('carteleras')
          .select('titulo, obra, funcion, sala, precio_usd')
          .eq('id', idObra)
          .maybeSingle();

        const nombreObra = obraDB?.titulo || obraDB?.obra || 'Obra Teatrando';
        const funcion = obraDB?.funcion || 'Función Principal';
        const sala = obraDB?.sala || 'Sala Principal';
        const precioUsd = Number(obraDB?.precio_usd || data.amount || 15);
        const precioVes = Number(data.amountVes || (precioUsd * (data.exchangeRate || 1)));

        // D. Insertar el boleto oficial confirmado en la tabla tickets
        await query(
          `INSERT INTO public.tickets
            (ticket_id, id_obra, obra, funcion, sala, asiento, fecha_funcion,
             precio_usd, precio_ves, tasa_bcv, ref_pago, nombre_cliente, email_cliente,
             estado, utilizado, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW())`,
          [
            ticketId,
            idObra,
            nombreObra,
            funcion,
            sala,
            asiento,
            fechaFuncion || now.toISOString().split('T')[0],
            precioUsd,
            precioVes,
            Number(data.exchangeRate || 1),
            `PL-${referenciaBancaria}`,
            data.payer?.name || pagoExistente?.customer_nombre || 'Espectador',
            data.payer?.email || pagoExistente?.customer_email || '',
            'valido',
            false,
          ]
        );

        logger.info('Boleto emitido exitosamente por Webhook de PagoLink', {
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
