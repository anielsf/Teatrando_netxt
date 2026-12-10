/**
 * API Route: /api/tickets/estado
 * GET: Consulta el estado actualizado de varios tickets por sus IDs
 * Usado por el TicketValidator para polling en tiempo real
 */
import { query } from '@/lib/db';
import { requireAdminOrGrupoTH } from '@/lib/auth';
import { withErrorHandler } from '@/lib/logger';

export const dynamic = 'force-dynamic';

async function GET(req: Request) {
  const authResult = await requireAdminOrGrupoTH();
  if (authResult instanceof Response) return authResult;

  const url = new URL(req.url);
  const recientes = url.searchParams.get('recientes');

  if (recientes === 'true') {
    const rows = await query(
      `SELECT t.ticket_id, t.estado, t.utilizado, t.fecha_utilizacion, t.validado_por,
              t.asiento, t.nombre_cliente, t.hora_funcion, t.fecha_funcion,
              c.obra
       FROM public.tickets t
       LEFT JOIN public.carteleras c ON t.id_obra = c.id
       WHERE t.utilizado = true OR t.estado = 'canjeado'
       ORDER BY t.fecha_utilizacion DESC NULLS LAST, t.updated_at DESC
       LIMIT 15`
    );
    return Response.json(rows);
  }

  const idsRaw = url.searchParams.get('ids') || '';
  const ids = idsRaw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 20); // máximo 20 por llamada

  if (ids.length === 0) {
    return Response.json([]);
  }

  const placeholders = ids.map((_, i) => `$${i + 1}`).join(', ');
  const rows = await query(
    `SELECT t.ticket_id, t.estado, t.utilizado, t.fecha_utilizacion, t.validado_por,
            t.asiento, t.nombre_cliente, t.hora_funcion, t.fecha_funcion,
            c.obra
     FROM public.tickets t
     LEFT JOIN public.carteleras c ON t.id_obra = c.id
     WHERE UPPER(t.ticket_id) IN (${placeholders})`,
    ids
  );

  return Response.json(rows);
}

const GET_H = withErrorHandler(GET);
export { GET_H as GET };
