import { NextResponse, type NextRequest } from 'next/server';
import { createHmac } from 'node:crypto';
import { IDENTITY_COOKIE, sessionFor, hasSessionSecret } from './lib/identity';
import { supabaseAdmin } from './lib/supabaseAdmin';
import { budget, sameOriginWrite, trustedClientAddress, validContentLength } from './lib/guard';
import { approved } from './lib/legalPolicy';
import { closedBetaEnabled, betaRequestAllowed } from './lib/betaPolicy';

export const config = { matcher: ['/api/:path*','/u/:path*','/invite/:path*'] };
const fail=(status:number,error:string)=>NextResponse.json({error},{status,headers:{'Cache-Control':'private, no-store'}});

export async function proxy(req:NextRequest) {
  const path=req.nextUrl.pathname.replace(/\/$/,'');
  const prod=process.env.NODE_ENV==='production';
  const publicLaunch=approved() && process.env.HMO_PROVIDER_CLEARANCE==='approved';
  if(!path.startsWith('/api/')) {
    if(closedBetaEnabled){
      try {const session=await sessionFor(req.cookies.get(IDENTITY_COOKIE)?.value); if(!session?.accepted)return NextResponse.redirect(new URL('/',req.url));}
      catch{return fail(503,'busy');}
    } else if(prod && !publicLaunch) return fail(503,'paused');
    return NextResponse.next();
  }
  const write=!['GET','HEAD'].includes(req.method);
  // Next normalizes loopback IPs to localhost in development. Spotify
  // requires the numeric address, so preserve that exact origin and port.
  const local=req.nextUrl.origin;
  const loopback=local.replace('://localhost', '://127.0.0.1');
  const expected=prod?'https://hearmeoutt.art':req.headers.get('origin')===loopback?loopback:local;
  if (write && !sameOriginWrite(req.headers.get('origin'),req.headers.get('sec-fetch-site'),expected))
    return fail(403,'origin_denied');
  const max=path==='/api/contact'||path==='/api/contact/inbox'?16000:path==='/api/spotify/import'?42*1024*1024: path==='/api/me'?1100000:path.startsWith('/api/groups/')?350000:65536;
  if (write && req.body && !validContentLength(req.headers.get('content-length'),max))
    return fail(413,'invalid_size');
  if(path==='/api/health') {
    if(prod && !closedBetaEnabled && !publicLaunch) return fail(503,'paused');
    return NextResponse.next();
  }
  if(closedBetaEnabled && !betaRequestAllowed(path,req.method))return fail(503,path==='/api/auth/signup'?'registration_paused':'connection_paused');
  if(path==='/api/auth/claim') return fail(403,'verified_recovery_required');
  if(path==='/api/auth/logout') return NextResponse.next();
  if(!hasSessionSecret()) return fail(503,'server_config');
  try {
    const auth=['/api/auth/signup','/api/auth/login'].includes(path);
    const publicContact=path==='/api/contact' && req.method==='POST';
    const session=auth||publicContact?null:await sessionFor(req.cookies.get(IDENTITY_COOKIE)?.value);
    if(!auth && !publicContact && !session) return fail(401,'not_registered');
    const limited=publicContact || ['/api/acknowledgements','/api/auth/logout-all','/api/trust','/api/contact/inbox'].includes(path) ||
      (['/api/me','/api/auth/spotify'].includes(path) && req.method==='DELETE');
    if(session && !session.accepted && !limited) return fail(428,'review_required');
    if(prod && !closedBetaEnabled && !limited && path!=='/api/auth/login' && !publicLaunch)
      return fail(503,'paused');
    // Render ingress MUST overwrite the trusted client header. A missing
    // address shares one restrictive bucket rather than skipping enforcement.
    const actor=session?.id || trustedClientAddress(req.headers.get('x-forwarded-for'));
    const cap=budget(path,req.method);
    const k=createHmac('sha256',process.env.SESSION_SECRET!).update((path.startsWith('/api/contact')?path+'|':'')+cap+'|'+actor).digest('hex');
    const {data,error}=await supabaseAdmin().rpc('hmo_hit',{k,cap});
    if(error) return fail(503,'busy');
    if(data!==true) return fail(429,'too_many_attempts');
    return NextResponse.next();
  } catch {return fail(503,'busy')}
}
