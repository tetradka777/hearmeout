import { createHash } from 'node:crypto';
import { legalDocuments } from './legalDocuments';
import { edition, required, revision, release } from './legalPolicy';
import { supabaseAdmin } from './supabaseAdmin';
import { betaEdition, betaRevision, betaNotice } from './betaPolicy';

export async function recordBetaAcknowledgement(userId:string) {
  const {error}=await supabaseAdmin().from('hmo_ack').upsert({
    user_id:userId,source:'renewal',purpose:'privacy',revision:betaRevision,edition:betaEdition,
    decision:'acknowledged',digest:createHash('sha256').update(JSON.stringify([betaEdition,betaNotice])).digest('hex'),
  },{onConflict:'user_id,purpose,revision',ignoreDuplicates:true});
  return !error;
}

export function documentDigest(){
  return createHash('sha256').update(JSON.stringify([edition,release,legalDocuments])).digest('hex');
}
export function receiptRows(user_id: string, source: 'signup'|'renewal') {
  return required.map(purpose => ({
    user_id, source, purpose, revision, edition,
    decision: purpose === 'privacy' ? 'acknowledged' : purpose === 'age' ? 'attested' : 'accepted',
    digest: documentDigest(),
  }));
}
export async function recordAcceptance(userId:string, source:'signup'|'renewal') {
  const {error} = await supabaseAdmin().from('hmo_ack').upsert(receiptRows(userId,source), {
    onConflict:'user_id,purpose,revision', ignoreDuplicates:true,
  });
  return !error;
}
