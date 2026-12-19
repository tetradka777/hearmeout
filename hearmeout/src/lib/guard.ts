export function sameOriginWrite(origin:string|null, site:string|null, expected:string) {
  return origin===expected && (!site || site==='same-origin');
}
export function budget(path:string, method:string) {
  if (path==='/api/auth/signup') return 4;
  if (path.startsWith('/api/auth/')) return 15;
  if (path==='/api/trust' && method==='POST') return 8;
  if (path==='/api/spotify/import') return 2;
  if (path==='/api/me' && method==='PATCH') return 20;
  if (path.includes('search')) return 60;
  if (method==='GET' || method==='HEAD') return 360;
  return 45;
}
