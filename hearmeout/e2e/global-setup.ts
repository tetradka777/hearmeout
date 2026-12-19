import fs from 'node:fs';
import path from 'node:path';

// Never mint an identity or read production credentials for tests.
export const TEST_USER_ID = 'caca09e0-a983-4e43-8260-4c9d9cd2e1dc';

export default async function globalSetup() {
  const value = process.env.HMO_ISOLATED_E2E_SESSION;
  if (!value || !/^[\w-]{43}$/.test(value) || !/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL || '')) {
    throw new Error('Use an isolated local Supabase fixture and its short-lived session.');
  }
  const state = {
    cookies: [{ name: 'hmo_uid', value, domain: '127.0.0.1', path: '/', expires: -1, httpOnly: true, secure: false, sameSite: 'Lax' as const }],
    origins: [],
  };
  const dir = path.join(__dirname, '.auth');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'user.json'), JSON.stringify(state));
}
