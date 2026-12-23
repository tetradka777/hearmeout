import test from 'node:test';
import assert from 'node:assert/strict';
import { assertIsolatedE2EEnv } from './e2eIsolation';

const isolated = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  HMO_ISOLATED_E2E_SESSION: 'A'.repeat(43),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-anon',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service',
  SESSION_SECRET: 'a-local-fixture-session-secret-only',
};
test('E2E preflight denies missing config or real/ambiguous service URL before dev server starts', () => {
  assert.throws(() => assertIsolatedE2EEnv({}));
  assert.throws(() => assertIsolatedE2EEnv({...isolated, NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co'}));
  assert.throws(() => assertIsolatedE2EEnv({...isolated, NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321@remote.example'}));
  assert.throws(() => assertIsolatedE2EEnv({...isolated, SUPABASE_SERVICE_ROLE_KEY:undefined}));
  assert.throws(() => assertIsolatedE2EEnv({...isolated, HMO_ISOLATED_E2E_SESSION:'short'}));
  assert.doesNotThrow(() => assertIsolatedE2EEnv(isolated));
});
