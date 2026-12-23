import { contactReceiptHash, newContactReceipt, parseContactAction } from '@/lib/publicContact';
import { activeContactOpen } from '@/lib/betaMembers';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers});
export async function POST(request:Request){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'json_required'},415);
 const action=parseContactAction(await request.json().catch(()=>null));if(!action)return json({error:'invalid_payload'},400);
 try{
  const db=supabaseAdmin();
  if(action.action==='submit'){
   if(!await activeContactOpen())return json({error:'contact_unavailable'},503);
   const receipt=newContactReceipt();
   const {error}=await db.from('hmo_public_contact').insert({receipt_hash:contactReceiptHash(receipt),kind:action.kind,message:action.message});
   return error?json({error:'contact_unavailable'},503):json({receipt},201);
  }
  const {data,error}=await db.from('hmo_public_contact').select('kind,message,reply,status,created_at,replied_at').eq('receipt_hash',contactReceiptHash(action.receipt)).maybeSingle();
  if(error)return json({error:'contact_unavailable'},503);
  return data?json({ticket:data}):json({error:'not_found'},404);
 }catch{return json({error:'contact_unavailable'},503)}
}
