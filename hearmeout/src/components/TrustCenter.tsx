'use client';
import { useState, useEffect, useId, type FormEvent, type ReactNode } from 'react';
import Image from 'next/image';
import gateStyles from './reviewGate17.module.css';
import { artEnabled, chooseArt, forgetArt } from '@/lib/artStorage';
import { approved, edition, required, release, type Confirmations } from '@/lib/legalPolicy';
import { closedBetaEnabled, betaEdition, betaNotice } from '@/lib/betaPolicy';

export const emptyChoices: Confirmations = {terms:false,community:false,privacy:false,age:false};
const labels = {
  terms: ['I agree to the ', 'Terms of Service'],
  community: ['I agree to the ', 'Community Guidelines and Acceptable Use'],
  privacy: ['I acknowledge the ', 'Privacy Policy'],
  age: ['I meet the age and capacity rules in ', 'Age Requirements'],
} as const;

export function Choices({value,change,error}:{error?:string;value:Confirmations;change:(v:Confirmations)=>void}) {
  const prefix=useId();
  return <fieldset className="check80">
    <legend>required confirmations</legend>
    {!approved() && <p role="status">Registration is paused until the draft terms and age rules are approved.</p>}
    <p className="ferr" id={prefix+"error"} role="alert">{error}</p>
    {required.map(k=>{
      const id=prefix+k;
      const [action,title]=labels[k];
      return <div key={k}>
        <input id={id} type="checkbox" required checked={value[k]} aria-labelledby={id+'-text'} aria-describedby={error ? prefix+"error" : undefined}
          onChange={e=>change({...value,[k]:e.target.checked})}/>
        <span id={id+'-text'}><label htmlFor={id}>{action}</label><a href={'/legal/'+k} target="_blank" rel="noopener noreferrer">{title}</a>.</span>
      </div>;
    })}
  </fieldset>;
}

export function ReviewGate({beta=closedBetaEnabled}: {beta?:boolean}) {
  const [betaRead,setBetaRead]=useState(false);
  const [betaBusy,setBetaBusy]=useState(false);
  const [choices,set]=useState(emptyChoices);
  const [message,setMessage]=useState('');
  const [confirmation,setConfirmation]=useState('');
  const [connectionMessage,setConnectionMessage]=useState('');
  const [deleting,setDeleting]=useState(false);
  return <main className={`rd functional81 ${gateStyles.page}`}><div className={`trust80 standalone80 ${gateStyles.content}`}>
    <header className={gateStyles.header}>
      <Image src="/hmo-loop.png" alt="" width={34} height={34} unoptimized />
      <span>hearmeout</span><small>account &amp; privacy</small>
    </header>
    <section className={gateStyles.intro}>
    <h1>{beta?'welcome to the closed beta':approved()?'review updated terms':'account access paused'}</h1>
    <p>{beta?'Your existing account and music are still here. Read this short beta notice before continuing.':approved()?`Review the current edition (${edition}) before continuing.`:'The draft terms are not in effect and cannot be accepted.'} You can still manage your data below.</p>
    </section>
    {beta&&<form onSubmit={async e=>{
      e.preventDefault(); if(!betaRead||betaBusy)return; setBetaBusy(true);setMessage('');
      try{const r=await fetch('/api/acknowledgements',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({purpose:'closed_beta',edition:betaEdition,acknowledged:true})});
        if(r.ok)location.reload();else setMessage('Unable to record the beta acknowledgement. Please try again.');
      }catch{setMessage('Unable to record the beta acknowledgement. Please try again.');}finally{setBetaBusy(false);}
    }}>
      <div className="check80"><p><strong>closed beta · {betaEdition}</strong></p>{betaNotice.map(line=><p key={line}>{line}</p>)}
      <label><input type="checkbox" required checked={betaRead} onChange={e=>setBetaRead(e.target.checked)}/> I have read and acknowledge the beta notice.</label></div>
      <button className="btn" disabled={!betaRead||betaBusy}>continue to hearmeout</button>
    </form>}
    {!beta&&approved()&&<form onSubmit={async e=>{
      e.preventDefault();
      const r=await fetch('/api/acknowledgements',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({edition,choices})}).catch(()=>null);
      if(r?.ok) location.reload(); else setMessage('Unable to record these choices. Please check the publication status.');
    }}>
      <Choices value={choices} change={set}/>
      <button className="btn">continue</button>
    </form>}
    <nav className={gateStyles.actions} aria-label="account actions">
    <a href={beta?'/legal/beta':'/legal'} target="_blank" rel="noreferrer">{beta?'beta notice':'all legal documents'}</a>
    <button className="btn ghost" onClick={async()=>{if((await fetch('/api/auth/logout',{method:'POST'})).ok){forgetArt(); location.reload()}}}>sign out</button>
    <button className="btn ghost" onClick={async()=>{
      if(!window.confirm('Stop Spotify sync and request removal of associated data?'))return;
      const r=await fetch('/api/auth/spotify',{method:'DELETE'}).catch(()=>null);
      setConnectionMessage(r?.ok?'No active Spotify connection remains. If a connection was removed, a data removal request was opened. This does not confirm removal. Review your app permissions in Spotify.':'Unable to disconnect. Try again.');
    }}>disconnect Spotify</button>
    </nav>
    <p role="status">{connectionMessage}</p>
    <TrustCenter pending/>
    <details className={gateStyles.danger}>
      <summary>delete account</summary>
      <p>Download your data first if you want to keep a copy. Account deletion is permanent and requires a sign-in within the last ten minutes.</p>
      <form onSubmit={async e=>{
        e.preventDefault();
        if(confirmation!=='DELETE'||deleting)return;
        setDeleting(true);
        setMessage('');
        try {
          const r=await fetch('/api/me',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:'DELETE'})});
          if(r.ok){forgetArt(); location.replace('/'); return}
          setMessage(r.status===403?'Sign out and sign in again before deleting.':r.status===409?'Deletion could not proceed. Submit an erasure request below for assistance.':'Deletion was not confirmed. Try again or submit an erasure request below.');
        } catch {setMessage('Deletion was not confirmed. Sign in again to check access, or request help.');}
        finally{setDeleting(false)}
      }}>
        <label>Type DELETE to confirm <input className="field" value={confirmation} onChange={e=>setConfirmation(e.target.value)} autoComplete="off" required/></label>
        <button className="btn ghost" disabled={deleting||confirmation!=='DELETE'}>permanently delete account</button>
      </form>
    </details>
    <p role="status">{message}</p>
  </div></main>;
}

type Summary={blocked:{id:string;name:string;handle:string}[];tickets:{id:string;kind:string;status:string}[]};
type Receipt={purpose:string;edition:string;decision:string;recorded_at:string};
export function TrustCenter({target,pending=false,ratingsExport}:{target?:string;pending?:boolean;ratingsExport?:ReactNode}) {
  const helpId=useId();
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
  return <div className="trust80 functional81">
    {!target&&<>
      <section>
        <h2>your data</h2>
        {ratingsExport}
        <p>The self-service JSON includes selected profile, rating, diary, listening and privacy records. It is not a full response to a privacy request. Sign in within the last ten minutes to download it. For missing records or a portable copy where applicable, use the access request below and describe what you need.</p>
        <button className="btn ghost" disabled={busy} onClick={()=>send('export')}>download account data (JSON)</button>
      </section>
      <section>
      <h2>optional device storage</h2>
      <p>Cache album details, artist photos and colours until you sign out or withdraw permission. Other people on this device may see what you explored.</p>
      <button className="btn ghost" disabled={busy||(!enabled && (!approved()||pending))} onClick={async()=>{
        setBusy(true);
        const ok=await chooseArt(enabled?'withdraw':'accept');
        setEnabled(artEnabled());
        setBusy(false);
        setMessage(ok?'Storage preferences updated.':'Could not save your preference. Check browser privacy settings or clear site data.');
        refresh(t=>t+1);
      }}>{enabled?'withdraw and clear cache':'allow device cache'}</button>
      {!approved()&&!enabled&&<small>Off during draft review.</small>}
      <a href="/legal/cookies" target="_blank" rel="noreferrer">cookie policy</a>
      </section>
      <section>
        <h2>privacy records</h2>
        {closedBetaEnabled&&<a href="/legal/beta" target="_blank" rel="noreferrer">current closed beta notice</a>}
        <p>Agreements and acknowledgements are separate from optional permissions. We do not use advertising or analytics cookies.</p>
        {events?.map(r=><p key={r.purpose+r.recorded_at}>{r.purpose.replaceAll('_',' ')} · {r.decision}<br/><small>{r.edition} · {new Date(r.recorded_at).toLocaleDateString()}</small></p>)}
      </section>
      {!pending&&<section><h2>blocked people</h2>
        {data?.blocked.length===0&&<p>No blocked accounts.</p>}
        {data?.blocked.map(b=><button key={b.id} className="btn ghost" disabled={busy} onClick={()=>send('unblock',{userId:b.id})}>unblock {b.handle}</button>)}
      </section>}
    </>}
    {target&&<><p>Blocking ends this friendship and pending invitations. You may still see public posts and shared groups. Unblocking does not restore a friendship.</p>
      <button disabled={!data||busy} className="btn ghost" onClick={()=>send(blocked?'unblock':'block',{userId:target})}>{blocked?'unblock':'block this person'}</button></>}
    <form className="request81" onSubmit={submit}>
      <h2>{target?'report a concern':'requests and reports'}</h2>
      <label>reason<select className="field" name="kind">
        {!target&&<><option value="access">access my information</option><option value="correct">correct information</option><option value="restrict">restrict processing</option><option value="object">object to processing</option><option value="erase">request erasure</option><option value="withdraw">withdraw permission</option><option value="appeal">appeal a decision</option></>}
        {!pending&&<><option value="user">report a user</option><option value="content">report content</option><option value="copyright">copyright concern</option><option value="illegal">illegal content</option></>}
      </select></label>
      <label>details<textarea className="field" name="details" aria-describedby={helpId} required minLength={10} maxLength={3000} rows={4}/></label>
      <p id={helpId}>Describe what happened in 10–3,000 characters. Include a link or handle if relevant. Leave out passwords and identity documents.</p>
      <button disabled={busy} className="btn">{target?'send report':'submit request'}</button>
    </form>
    <p role="status">{message}</p>
    {!target&&data?.tickets.map(t=><p key={t.id}>{t.kind} · {t.status}<br/><small>{t.id}</small></p>)}
    {release.contact&&<a href={'mailto:'+release.contact}>contact the operator</a>}
  </div>;
}
