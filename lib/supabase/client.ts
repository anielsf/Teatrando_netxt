/**
 * Cliente de Supabase para Client Components (Browser)
 * Usa @supabase/ssr para manejar la sesión con cookies HTTPOnly
 * NO usar en Server Components ni API Routes — usar server.ts
 */
import { createBrowserClient } from '@supabase/ssr';

export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY en el entorno.');
  }

  return createBrowserClient(url, anonKey);
}

// Singleton para uso en hooks y componentes de cliente
let browserClient: ReturnType<typeof createSupabaseBrowserClient> | null = null;

export function getSupabaseBrowserClient() {
  if (!browserClient) {
    browserClient = createSupabaseBrowserClient();
  }
  return browserClient;
}
