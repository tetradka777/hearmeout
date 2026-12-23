// Explicitly selected by the operator for this closed-beta release. This is
// independent of legalPolicy.approved(): the public-launch draft stays a draft.
export const closedBetaEnabled = true;
export const betaEdition = '0.9-closed-beta.1';
export const betaRevision = 'closed-beta-1';
export const betaNotice = [
  'HearMeOut is an independent, non-commercial closed beta for existing accounts. New registrations are not open. Public launch documents are still under review; this notice is not approval of those documents.',
  'Your profile and previously saved music data remain. New scores are visible to signed-in beta members; review text can be public within the beta or friends-only. Existing private ratings remain protected until you choose to publish them.',
  'Catalog requests and artwork may involve third-party providers; network and request information may be transmitted to those providers. New Spotify authorisations and optional artwork persistence are paused during the beta. Listening-history imports are voluntary.',
  'You can manage your visibility, export or delete your account, disconnect Spotify and raise a privacy or content issue. Use the account privacy tools or the contact form (when available).',
  'Continuing acknowledges this information for the beta only. It is not consent for optional processing or acceptance of the draft public-launch terms.',
] as const;
type Receipt = { purpose:string; decision:string; revision:string; edition:string };
export function betaMemberPresent(value:unknown,userId:string):boolean {
  const rows=Array.isArray(value)?value:[value];return rows.some(r=>!!r&&typeof r==='object'&&Object.hasOwn(r,'user_id')&&(r as {user_id?:unknown}).user_id===userId);
}
export function betaAccountAccepted(authUserId:string|null, receipts:Receipt[],member:boolean):boolean {
  return !!authUserId && member && receipts.some(r=>r.purpose==='privacy' && r.decision==='acknowledged' && r.revision===betaRevision && r.edition===betaEdition);
}
export function betaChoiceConfirmed(body:unknown):boolean {
  if(!body || typeof body!=='object' || Array.isArray(body))return false;
  const x=body as Record<string,unknown>;
  return Object.hasOwn(x,'purpose') && Object.hasOwn(x,'edition') && Object.hasOwn(x,'acknowledged') && x.purpose==='closed_beta' && x.edition===betaEdition && x.acknowledged===true;
}
export function betaRequestAllowed(path:string,method:string):boolean {
  if(path==='/api/auth/signup' || path==='/api/auth/callback/spotify')return false;
  if(path==='/api/auth/spotify')return method==='DELETE';
  return true;
}
