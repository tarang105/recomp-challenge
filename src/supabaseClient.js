import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://sfaxuuqryjihsijfxmdf.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable__N_UwBNR1Tu0622Kd-FJUw_pcGJ5yUS';
export const EDGE_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/health-sync`;
export const GOOGLE_HEALTH_SYNC_URL = `${SUPABASE_URL}/functions/v1/google-health-sync`;

let currentClient = null;
let currentCode = null;

/**
 * Returns a Supabase client configured with the x-challenge-code header
 * so Postgres RLS scopes all queries strictly to this duo's shared code.
 */
export function getSupabase(challengeCode) {
  const normalized = (challengeCode || '').trim().toLowerCase();
  if (!normalized) return null;
  if (currentClient && currentCode === normalized) return currentClient;
  currentCode = normalized;
  currentClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        'x-challenge-code': normalized
      }
    }
  });
  return currentClient;
}
