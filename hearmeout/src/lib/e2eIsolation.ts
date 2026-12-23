/**
 * Validate explicitly supplied disposable local fixture configuration, before
 * Playwright can start Next or reuse a web server. Never read or echo secrets.
 */
export function assertIsolatedE2EEnv(env: Readonly<Record<string, string | undefined>>): void {
  if (
    !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(env.NEXT_PUBLIC_SUPABASE_URL || '') ||
    !/^[\w-]{43}$/.test(env.HMO_ISOLATED_E2E_SESSION || '') ||
    !env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    !env.SUPABASE_SERVICE_ROLE_KEY ||
    env.SUPABASE_SERVICE_ROLE_KEY === env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    (env.SESSION_SECRET || '').length < 32
  ) {
    throw new Error('E2E is disabled until an explicit isolated local Supabase fixture, its keys, and a short-lived fixture session are configured.');
  }
}
