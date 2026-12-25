import { useMemo } from 'react';
import { getSupabaseEnvStatus } from '@/src/services/supabase/env';

export function useSupabaseStatus() {
  return useMemo(() => getSupabaseEnvStatus(), []);
}
