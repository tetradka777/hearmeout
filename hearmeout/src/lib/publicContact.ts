import { createHash, randomBytes } from 'node:crypto';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RECEIPT=/^[A-Za-z0-9_-]{43}$/;
const kinds=['privacy','copyright','accessibility','help'] as const;
type Kind=typeof kinds[number];
type ContactAction={action:'submit';kind:Kind;message:string}|{action:'check';receipt:string};
function obj(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value)}
function keys(o:Record<string,unknown>,allowed:string[]){return Object.keys(o).length===allowed.length&&allowed.every(k=>Object.hasOwn(o,k))}
export function parseContactAction(input:unknown):ContactAction|null{
 if(!obj(input))return null;
 if(input.action==='submit'&&keys(input,['action','kind','message'])&&typeof input.kind==='string'&&kinds.includes(input.kind as Kind)&&typeof input.message==='string'){
  const message=input.message.trim();if(message.length>=10&&message.length<=2000)return{action:'submit',kind:input.kind as Kind,message};
 }
 if(input.action==='check'&&keys(input,['action','receipt'])&&typeof input.receipt==='string'&&RECEIPT.test(input.receipt))return{action:'check',receipt:input.receipt};
 return null;
}
export function parseContactReply(input:unknown){
 if(!obj(input)||!keys(input,['id','reply','closed'])||typeof input.id!=='string'||!UUID.test(input.id)||typeof input.reply!=='string'||typeof input.closed!=='boolean')return null;
 const reply=input.reply.trim();return reply.length>=1&&reply.length<=2000?{id:input.id,reply,closed:input.closed}:null;
}
export const newContactReceipt=()=>randomBytes(32).toString('base64url');
export const contactReceiptHash=(receipt:string)=>createHash('sha256').update(receipt).digest('hex');
export function isContactOperator(id:string,value=process.env.HMO_CONTACT_OPERATOR_ID??''){return UUID.test(id)&&UUID.test(value)&&id.toLowerCase()===value.toLowerCase();}
export function contactOpen(enabled=process.env.HMO_CONTACT_OPEN??'',operator=process.env.HMO_CONTACT_OPERATOR_ID??''){return enabled==='yes'&&UUID.test(operator);}
