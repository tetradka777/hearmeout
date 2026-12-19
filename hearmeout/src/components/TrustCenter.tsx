'use client';
import { useState, useEffect, type FormEvent } from 'react';
import { artEnabled, chooseArt, forgetArt } from '@/lib/artStorage';
import { approved, edition, required, release, type Confirmations } from '@/lib/legalPolicy';

export const emptyChoices: Confirmations = {terms:false,community:false,privacy:false,age:false};
const labels = {
  terms:'I agree to the Terms of Service.',
  community:'I agree to the Community Guidelines and acceptable use rules.',
  privacy:'I acknowledge the Privacy Policy. This does not opt me into optional processing.',
  age:'I meet the age and capacity requirements described in Age Requirements.',
};
export function Choices({value,change}:{value:Confirmations;change:(v:Confirmations)=>void}) {
  return <fieldset className="check80">
    <legend>before you join · required</legend>
    {!approved() && <p role="status">Draft for review. Registration is paused until the terms and age rules are approved.</p>}
    {required.map(k=><div key={k}>
      <label><input type="checkbox" required checked={value[k]} onChange={e=>change({...value,[k]:e.target.checked})}/>{labels[k]}</label>
      <a href={'/legal/'+k} target="_blank" rel="noopener noreferrer">read {k}</a>
    </div>)}
    <a target="_blank" rel="noopener noreferrer" href="/legal/cookies">cookie policy</a>
  </fieldset>;
}

export function ReviewGate() {
  const [choices,set]=useState(emptyChoices);
  const [message,setMessage]=useState('');
  return <main className="rd"><div className="trust80 standalone80">
    <h1>review updated terms</h1>
    <p>Review the current edition ({edition}) before continuing. Your account has not been deleted.</p>
    <form onSubmit={async e=>{
      e.preventDefault();
      const r=await fetch('/api/acknowledgements',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({edition,choices})}).catch(()=>null);
      if(r?.ok) location.reload(); else setMessage('Unable to record these choices. Please check the publication status.');
    }}>
      <Choices value={choices} change={set}/>
      <button className="btn">continue</button>
      <p role="alert">{message}</p>
    </form>
    <a href="/legal" target="_blank" rel="noreferrer">all legal documents</a>
    <button className="btn ghost" onClick={async()=>{if((await fetch('/api/auth/logout',{method:'POST'})).ok){forgetArt(); location.reload()}}}>sign out</button>
    <button className="btn ghost" onClick={async()=>{
      if(!window.confirm('Stop Spotify sync and request removal of associated data?'))return;
      const r=await fetch('/api/auth/spotify',{method:'DELETE'}).catch(()=>null);
      setMessage(r?.ok?'Spotify disconnected. Review your app permissions in Spotify.':'Unable to disconnect. Try again.');
    }}>disconnect Spotify</button>
    <TrustCenter pending/>
  </div></main>;
}

type Summary={blocked:{id:string;name:string;handle:string}[];tickets:{id:string;kind:string;status:string}[]};
type Receipt={purpose:string;edition:string;decision:string;recorded_at:string};
export function TrustCenter({target,pending=false}:{target?:string;pending?:boolean}) {
  const [enabled,setEnabled]=useState(artEnabled);
  const [data,setData]=useState<Summary>();
  const [events,setEvents]=useState<Receipt[]>();
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [tick,refresh]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    async function read(url:string) {
      const r=await fetch(url,{signal:controller.signal});
      if(!r.ok) throw Error();
      return r.json();
    }
    void Promise.all([read('/api/trust'),read('/api/acknowledgements')]).then(([summary,receipts])=>{
      if(!controller.signal.aborted){setData(summary);setEvents(receipts.events)}
    }).catch(()=>{if(!controller.signal.aborted)setMessage('Could not load your privacy records.')});
    return ()=>controller.abort();
  },[tick]);
  async function send(action:string,body:Record<string,unknown>={}) {
    if(busy)return;
    setBusy(true);setMessage('');
    try {
      const r=await fetch('/api/trust',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...body})});
      if(!r.ok){
        setMessage(r.status===403?'Sign out and sign in again before exporting.':r.status===413?'Use the access request below for a larger archive.':'Request not saved. Check the details and retry.');
        return false;
      }
      if(action==='export'){
        const url=URL.createObjectURL(await r.blob()),a=document.createElement('a');
        a.href=url;a.download='hearmeout-data.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
        setMessage('Download requested. Keep this private file safe.');
      }else if(action==='block'||action==='unblock') location.reload();
      else {const ticket=await r.json();setMessage('Request recorded · '+ticket.id);refresh(t=>t+1)}
      return true;
    } catch {setMessage('Network error. Check your requests before retrying.');return false}
    finally{setBusy(false)}
  }
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form=e.currentTarget,fields=new FormData(form),kind=String(fields.get('kind'));
    if(await send(['user','content','copyright','illegal'].includes(kind)?'report':'request',{kind,details:fields.get('details'),userId:target})) form.reset();
  }
  const blocked=data?.blocked.some(b=>b.id===target);
  return <div className="trust80">
    {!target&&<>
      <section className="tile"><h2>privacy records</h2>
      <p>These are contractual choices and notices. No optional advertising or analytics switches are enabled.</p>
      <a href="/legal/cookies" target="_blank" rel="noreferrer">cookies and device storage</a>
      <h3>optional device storage</h3>
      <p>Remember album details, artist photos and colours on this device for faster loading until sign-out or withdrawal. Other people using this browser may see what you explored.</p>
      <button className="btn ghost" disabled={busy||(!enabled && (!approved()||pending))} onClick={async()=>{
        setBusy(true);
        const ok=await chooseArt(enabled?'withdraw':'accept');
        setEnabled(artEnabled());
        setBusy(false);
        setMessage(ok?'Storage preferences updated.':'Could not save your preference. Check browser privacy settings or clear site data.');
        refresh(t=>t+1);
      }}>{enabled?'withdraw and clear cache':'allow device cache'}</button>
      {!approved()&&!enabled&&<small>Off during draft review.</small>}
      {events?.map(r=><p key={r.purpose+r.recorded_at}>{r.purpose} · {r.decision}<br/><small>{r.edition} · {new Date(r.recorded_at).toLocaleDateString()}</small></p>)}
      <h3>your data</h3><p>Download your account records as JSON. For security, sign in within the last ten minutes. For missing records, request access below.</p>
      <button className="btn" disabled={busy} onClick={()=>send('export')}>download my data</button>
      </section>
      {!pending&&<section className="tile"><h2>blocked people</h2>
        {data?.blocked.length===0&&<p>No blocked accounts.</p>}
        {data?.blocked.map(b=><button key={b.id} className="btn ghost" disabled={busy} onClick={()=>send('unblock',{userId:b.id})}>unblock {b.handle}</button>)}
      </section>}
    </>}
    {target&&<><p>Blocking ends this friendship and pending invitations. You may still see public posts and shared groups. Unblocking does not restore a friendship.</p>
      <button disabled={!data||busy} className="btn ghost" onClick={()=>send(blocked?'unblock':'block',{userId:target})}>{blocked?'unblock':'block this person'}</button></>}
    <form className="tile" onSubmit={submit}>
      <h2>{target?'report a concern':'requests and reports'}</h2>
      <label>reason<select className="field" name="kind">
        {!target&&<><option value="access">access my information</option><option value="correct">correct information</option><option value="restrict">restrict processing</option><option value="object">object to processing</option><option value="erase">request erasure</option><option value="withdraw">withdraw permission</option><option value="appeal">appeal a decision</option></>}
        {!pending&&<><option value="user">report a user</option><option value="content">report content</option><option value="copyright">copyright concern</option><option value="illegal">illegal content</option></>}
      </select></label>
      <label>details<textarea className="field" name="details" required minLength={10} maxLength={3000} rows={4}/></label>
      <p>Include a link or handle and what happened. Use 10–3,000 characters. Never send passwords or identity documents.</p>
      <button disabled={busy} className="btn">submit request</button>
    </form>
    <p role="status">{message}</p>
    {!target&&data?.tickets.map(t=><p key={t.id}>{t.kind} · {t.status}<br/><small>{t.id}</small></p>)}
    {release.contact&&<a href={'mailto:'+release.contact}>contact the operator</a>}
  </div>;
}
