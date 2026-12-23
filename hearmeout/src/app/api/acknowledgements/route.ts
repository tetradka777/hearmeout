import { currentSession } from '@/lib/identity';
import { edition,confirmed,approved } from '@/lib/legalPolicy';
import { recordAcceptance, documentDigest, recordBetaAcknowledgement } from '@/lib/acknowledgements';
import { closedBetaEnabled, betaChoiceConfirmed } from '@/lib/betaPolicy';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET() {
  const session=await currentSession();
  if(!session) return Response.json({}, {status:401});
  const db=supabaseAdmin();
  const [terms,art]=await Promise.all(['hmo_ack','hmo_art_choices'].map(table=>
    db.from(table).select('purpose,edition,decision,recorded_at').eq('user_id',session.id)
      .order('recorded_at',{ascending:false}).limit(100)));
  if(terms.error || art.error) return Response.json({}, {status:503});
  return Response.json({events:[...terms.data,...art.data]});
}
export async function POST(request:Request) {
  const session=await currentSession();
  if(!session) return Response.json({}, {status:401});
  const body=await request.json().catch(()=>null);
  if(body?.purpose==='closed_beta'){
    if(!closedBetaEnabled || !betaChoiceConfirmed(body))return Response.json({error:'review_required'},{status:428});
    const ok=await recordBetaAcknowledgement(session.id);
    return Response.json({ok},{status:ok?200:503});
  }
  if(body?.purpose==='art_cache'){
    const decision=body.decision;
    if(!['accept','decline','withdraw'].includes(decision) || body.edition!==edition)
      return Response.json({}, {status:400});
    if(decision==='accept' && (!session.accepted || !approved() || request.headers.get('sec-gpc')==='1'))
      return Response.json({}, {status:428});
    const {error}=await supabaseAdmin().from('hmo_art_choices').insert({
      user_id:session.id,edition,decision,digest:documentDigest()
    });
    return Response.json({ok:!error},{status:error?503:200});
  }
  if(!approved() || body?.edition!==edition || !confirmed(body?.choices))
    return Response.json({error:'review_required'},{status:428});
  const ok=await recordAcceptance(session.id,'renewal');
  return Response.json({ok},{status:ok?200:503});
}
