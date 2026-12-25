export interface SupabaseEnvStatus {
  configured: boolean;
  url: string | null;
  anonKeyPresent: boolean;
  reason?: string;
}

const PLACEHOLDER_MARKERS = ['seu-projeto', 'sua-chave', 'your-project', 'your-anon-key'];

function isPlaceholder(value: string): boolean {
  const lowered = value.toLowerCase();
  return PLACEHOLDER_MARKERS.some((marker) => lowered.includes(marker));
}

export function getSupabaseEnvStatus(): SupabaseEnvStatus {
  const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
  const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

  if (!rawUrl || !rawAnonKey) {
    return {
      configured: false,
      url: null,
      anonKeyPresent: false,
      reason: 'Variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY ainda não foram definidas neste ambiente.',
    };
  }

  if (isPlaceholder(rawUrl) || isPlaceholder(rawAnonKey)) {
    return {
      configured: false,
      url: null,
      anonKeyPresent: false,
      reason: 'As variáveis do Supabase ainda contêm valores de exemplo.',
    };
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        configured: false,
        url: null,
        anonKeyPresent: true,
        reason: 'VITE_SUPABASE_URL precisa iniciar com https:// ou http://.',
      };
    }
  } catch {
    return {
      configured: false,
      url: null,
      anonKeyPresent: true,
      reason: 'VITE_SUPABASE_URL não possui um formato de URL válido.',
    };
  }

  return {
    configured: true,
    url: rawUrl,
    anonKeyPresent: true,
  };
}
