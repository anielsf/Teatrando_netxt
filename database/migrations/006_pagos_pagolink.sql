-- ============================================================
-- MIGRACIÓN 006: Registro y Conciliación de Pagos PagoLink (Versión Limpia)
-- Ejecutar en: Supabase Dashboard → SQL Editor
-- ============================================================

CREATE TABLE IF NOT EXISTS public.pagos_pagolink (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id VARCHAR(120) NOT NULL UNIQUE,       -- ID de sesión retornado por PagoLink (txn_...)
  numero_cobro VARCHAR(60),                      -- Número legible (ej. 8638-9039)
  ticket_id VARCHAR(100),                        -- Enlace al ticket emitido (ej. TCK-...)
  id_obra UUID,                                  -- ID de la obra
  usuario_id UUID,                               -- ID del usuario en auth.users
  asiento VARCHAR(20) NOT NULL,
  fecha_funcion VARCHAR(50),
  monto_usd NUMERIC(10, 2) NOT NULL,
  tasa_bcv NUMERIC(12, 4),
  monto_ves NUMERIC(14, 2),
  moneda VARCHAR(10) DEFAULT 'USD',
  estado VARCHAR(40) DEFAULT 'pendiente',        -- 'pendiente', 'pagado', 'fallido', 'expirado'
  metodo_usado VARCHAR(50),                      -- 'pago_movil', 'c2p', 'binance', 'transferencia', etc.
  referencia_bancaria VARCHAR(100),              -- Referencia final devuelta por el banco
  checkout_url TEXT,                             -- URL del checkout generado
  customer_nombre VARCHAR(150),
  customer_email VARCHAR(150),
  customer_tax_id VARCHAR(50),                   -- Cédula / RIF (ej. V12345678)
  customer_phone VARCHAR(50),
  ambiente VARCHAR(20) DEFAULT 'test',           -- 'test' o 'live'
  metadata JSONB DEFAULT '{}'::jsonb,            -- Respuesta en bruto o datos adicionales
  creado_en TIMESTAMPTZ DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ DEFAULT NOW()
);

-- Índices para optimizar consultas de conciliación
CREATE INDEX IF NOT EXISTS idx_pagos_pagolink_session_id ON public.pagos_pagolink(session_id);
CREATE INDEX IF NOT EXISTS idx_pagos_pagolink_ticket_id ON public.pagos_pagolink(ticket_id);
CREATE INDEX IF NOT EXISTS idx_pagos_pagolink_usuario ON public.pagos_pagolink(usuario_id);
CREATE INDEX IF NOT EXISTS idx_pagos_pagolink_estado ON public.pagos_pagolink(estado);
CREATE INDEX IF NOT EXISTS idx_pagos_pagolink_fecha ON public.pagos_pagolink(creado_en DESC);

-- Habilitar Row Level Security (RLS)
ALTER TABLE public.pagos_pagolink ENABLE ROW LEVEL SECURITY;

-- Limpiar políticas previas si existían
DROP POLICY IF EXISTS "pagos_pagolink_select_all" ON public.pagos_pagolink;
DROP POLICY IF EXISTS "pagos_pagolink_insert_all" ON public.pagos_pagolink;
DROP POLICY IF EXISTS "pagos_pagolink_update_all" ON public.pagos_pagolink;
DROP POLICY IF EXISTS "pagos_pagolink_select_propio" ON public.pagos_pagolink;
DROP POLICY IF EXISTS "pagos_pagolink_select_staff" ON public.pagos_pagolink;
DROP POLICY IF EXISTS "pagos_pagolink_insert_service" ON public.pagos_pagolink;
DROP POLICY IF EXISTS "pagos_pagolink_update_service" ON public.pagos_pagolink;
DROP POLICY IF EXISTS "pagos_pagolink_select_policy" ON public.pagos_pagolink;
DROP POLICY IF EXISTS "pagos_pagolink_insert_policy" ON public.pagos_pagolink;
DROP POLICY IF EXISTS "pagos_pagolink_update_policy" ON public.pagos_pagolink;

-- Políticas universales seguras (compatibles con profiles y service role):
CREATE POLICY "pagos_pagolink_select_policy" ON public.pagos_pagolink
  FOR SELECT USING (
    auth.uid() = usuario_id
    OR auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE profiles.id = auth.uid() 
      AND profiles.rol IN ('Admin', 'Grupo th')
    )
  );

CREATE POLICY "pagos_pagolink_insert_policy" ON public.pagos_pagolink
  FOR INSERT WITH CHECK (true);

CREATE POLICY "pagos_pagolink_update_policy" ON public.pagos_pagolink
  FOR UPDATE USING (true);
