import { currentSession } from '@/lib/identity';
import { parseContactReply } from '@/lib/publicContact';
import { activeContactOperator } from '@/lib/betaMembers';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers});
async function permitted(){const session=await currentSession();return !!session?.recent&&await activeContactOperator(session.id)}
export async function GET(){
 try{
  if(!await permitted())return json({error:'operator_sign_in_required'},403);
  const {data,error}=await supabaseAdmin().from('hmo_public_contact').select('id,kind,message,reply,status,created_at,replied_at').order('created_at',{ascending:false}).limit(100);
  return error?json({error:'contact_unavailable'},503):json({tickets:data||[]});
 }catch{return json({error:'contact_unavailable'},503)}
}
export async function POST(request:Request){
 try{
  if(!await permitted())return json({error:'operator_sign_in_required'},403);
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'json_required'},415);
  const input=parseContactReply(await request.json().catch(()=>null));if(!input)return json({error:'invalid_payload'},400);
  const {data,error}=await supabaseAdmin().from('hmo_public_contact').update({reply:input.reply,status:input.closed?'closed':'answered',replied_at:new Date().toISOString()}).eq('id',input.id).select('id').maybeSingle();
  return error?json({error:'contact_unavailable'},503):data?json({ok:true}):json({error:'not_found'},404);
 }catch{return json({error:'contact_unavailable'},503)}
}
