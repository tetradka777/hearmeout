// Database-backed fixed cohort; never use mutable handles to make authorization decisions.
import { supabaseAdmin } from './supabaseAdmin';
import { closedBetaEnabled } from './betaPolicy';
import { isContactOperator, contactOpen } from './publicContact';
import { spotifyTesterAllowed } from './spotifyTester';
export async function betaOperatorId():Promise<string|null>{
 if(!closedBetaEnabled)return null;
 try{const {data,error}=await supabaseAdmin().from('hmo_beta_members').select('user_id').eq('contact_operator',true).maybeSingle();
  return !error&&typeof data?.user_id==='string'?data.user_id:null;
 }catch{return null;}
}
export async function activeContactOpen(){
 return closedBetaEnabled?contactOpen('yes',await betaOperatorId()??''):contactOpen();
}
export async function activeContactOperator(id:string){
 return closedBetaEnabled?isContactOperator(id,await betaOperatorId()??''):isContactOperator(id);
}
export async function activeSpotifyTester(userId:string):Promise<boolean>{
 if(!closedBetaEnabled)return spotifyTesterAllowed(userId);
 try{const {data,error}=await supabaseAdmin().from('hmo_beta_members').select('spotify_tester').eq('user_id',userId).maybeSingle();
  return !error&&data?.spotify_tester===true;
 }catch{return false;}
}
