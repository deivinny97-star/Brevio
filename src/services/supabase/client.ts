import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { getSupabaseEnvStatus } from './env';

let cachedClient: SupabaseClient<Database> | null = null;

/**
 * Retorna o cliente Supabase apenas quando as variáveis públicas
 * (VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY) estão configuradas.
 * Nunca utiliza service_role no frontend.
 */
export function getSupabaseClient(): SupabaseClient<Database> | null {
  const status = getSupabaseEnvStatus();
  if (!status.configured || !status.url) {
    return null;
  }

  if (!cachedClient) {
    const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string).trim();
    cachedClient = createClient<Database>(status.url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }

  return cachedClient;
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnvStatus().configured;
}
