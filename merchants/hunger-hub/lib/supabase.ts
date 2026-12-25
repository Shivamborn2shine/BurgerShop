import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const env = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env) ?? {};

export const supabaseUrl = (env.VITE_SUPABASE_URL ?? '').trim();
export const supabasePublicKey = (
  env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  env.VITE_SUPABASE_ANON_KEY ??
  ''
).trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublicKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublicKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;
