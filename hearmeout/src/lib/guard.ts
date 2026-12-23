import { isIP } from 'node:net';

export function sameOriginWrite(origin:string|null, site:string|null, expected:string) {
  return origin===expected && (!site || site==='same-origin');
}
export function budget(path:string, method:string) {
  if (path==='/api/auth/signup') return 4;
  if (path.startsWith('/api/auth/')) return 15;
  if (path==='/api/trust' && method==='POST') return 8;
  if (path==='/api/contact') return 6;
  if (path==='/api/contact/inbox') return method==='GET'?30:10;
  if (path==='/api/spotify/import') return 2;
  if (path==='/api/me' && method==='PATCH') return 20;
  if (path.includes('search')) return 60;
  if (method==='GET' || method==='HEAD') return 360;
  return 45;
}

// A decimal byte count only. Never let NaN or signed/exponential strings
// pass a request-size comparison accidentally.
export function validContentLength(value: string | null, max: number): boolean {
  if (value === null || !/^\d+$/.test(value)) return false;
  const length = Number(value);
  return Number.isSafeInteger(length) && length <= max;
}
// Trust only the ingress-appended address; ingress must strip or overwrite
// untrusted headers as documented in the deployment review.
export function trustedClientAddress(value: string | null): string {
  const address = value?.split(',').at(-1)?.trim() ?? '';
  return isIP(address) ? address : 'unknown';
}
