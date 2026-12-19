import { revision, edition } from './legalPolicy';

const choice = 'hmo-art-cache';
const cacheKey = /^hmo-(?:artist-photos|img-colors|albums)-v\d+$/;
export function artEnabled() {
  try {
    return !(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl &&
      localStorage.getItem(choice) === revision;
  } catch { return false; }
}

export function forgetArt() {
  try {
    localStorage.removeItem(choice);
    for(let i=localStorage.length-1;i>=0;i--) {
      const key=localStorage.key(i);
      if(key && cacheKey.test(key)) localStorage.removeItem(key);
    }
    return true;
  } catch { return false; }
}

// Re-check on deferred writes, including those scheduled before a withdrawal.
export function artStorage() {
  return artEnabled() ? localStorage : null;
}

export async function chooseArt(decision:'accept'|'decline'|'withdraw') {
  if(decision!=='accept' && !forgetArt()) return false;
  try {
    const response=await fetch('/api/acknowledgements',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({edition,purpose:'art_cache',decision})});
    if(!response.ok) return false;
    if(decision==='accept'){
      localStorage.setItem(choice,revision);
      if(!artEnabled()){forgetArt();return false}
    }
    return true;
  } catch { return false; }
}

if(typeof window!=='undefined' && !artEnabled()) forgetArt();
