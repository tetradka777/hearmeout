import { createClient } from '@supabase/supabase-js';

function serverOnly() {
  if (typeof window !== 'undefined') throw new Error('Server-only database client');
}
const options = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };
// Service role bypasses RLS. Keep it separate from password authentication:
// Auth session state must never change the identity of an admin API client.
export function supabaseAdmin() {
  serverOnly();
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, options);
}
export function supabasePasswordAuth() {
  serverOnly();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key || key === process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Public auth client configuration unavailable');
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, options);
}