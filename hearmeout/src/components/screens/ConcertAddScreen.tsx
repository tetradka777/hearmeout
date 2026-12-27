'use client';
import { useMotionVariant } from '@/lib/useMotionVariant';
import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/lib/AppContext';
import { useCachedJson, invalidateJson, cachedJson } from '@/lib/cachedJson';
import { eventCopy } from '@/lib/eventCopy';
import { eventInTimeWindow, type MusicEvent } from '@/lib/musicEvents';
import type { ConcertFeedItem } from '@/app/api/concerts/route';
import { CONCERT_ATTENDANCE_URL, type ConcertAttendance, type ConcertStatus } from '@/lib/concertAttendance';
import { toLocale, regionDisplayName, type Language } from '@/lib/i18n';
import type { Device } from '@/lib/types';
import styles from './ConcertAddScreen.module.css';

function eventDate(date:string, language:Language){
  return new Date(date+'T00:00:00Z').toLocaleDateString(toLocale(language),{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
}
function eventPlace(event:MusicEvent,language:Language){
  return [event.venue,event.city,event.country?regionDisplayName(event.country,language):null].filter(Boolean).join(' · ');
}
function EventRow({event,language,onSelect}:{event:MusicEvent;language:Language;onSelect:()=>void}){
  const copy=eventCopy(language);
  const day=new Date(event.date+'T00:00:00Z');
  return <button type="button" data-motion-card="" className={styles.row} onClick={onSelect}>
    <span className={styles.date}><b>{day.getUTCDate()}</b><small>{day.toLocaleDateString(toLocale(language),{month:'short',timeZone:'UTC'})}</small></span>
    <span className={styles.meta}><b>{event.name}</b><small>{eventDate(event.date,language)} · {eventPlace(event,language)||copy.noLocation}</small></span>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 5l7 7-7 7"/></svg>
  </button>;
}
function BackButton({onClick,language}:{onClick:()=>void;language:Language}){
  return <button type="button" className={styles.back} onClick={onClick} aria-label={eventCopy(language).back}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>;
}

export function ConcertAddScreen(_props:{device:Device}){
  const {state}=useApp();
  return state.activeScreen==='concertAdd'? <ConcertAddContent/> : null;
}
function ConcertAddContent(){
  const {me,t,language,goBack,showToast}=useApp();
  const copy=eventCopy(language);
  const [query,setQuery]=useState(''),[debounced,setDebounced]=useState('');
  const [selected,setSelected]=useState<MusicEvent|null>(null),[manual,setManual]=useState(false);
  const [status,setStatus]=useState<ConcertStatus>('going');
  const [pending,setPending]=useState(false),[error,setError]=useState(false);
  useEffect(()=>{const timer=setTimeout(()=>setDebounced(query.trim()),420);return()=>clearTimeout(timer)},[query]);
  const country=me?.region?'&country='+encodeURIComponent(me.region):'';
  const recent=useCachedJson<{configured:boolean;items:ConcertFeedItem[]}>(me && debounced.length<2?'/api/concerts?recent=1'+country:null,{maxAgeMs:120000});
  const upcoming=useCachedJson<{configured:boolean;items:ConcertFeedItem[]}>(me && debounced.length<2?'/api/concerts'+(country?'?'+country.slice(1):''):null,{maxAgeMs:120000});
  const searching=query.trim().length>=2;
  const search=useCachedJson<{configured:boolean;items:MusicEvent[]}>(me&&debounced.length>=2?'/api/concerts?q='+encodeURIComponent(debounced)+country:null,{maxAgeMs:60000});
  const currentSearch=debounced===query.trim();
  const results=currentSearch?(search.data?.items||[]).filter(e=>e.kind==='concert'):[];
  const concertMotion=useMotionVariant(selected?`selected:${selected.id}`:manual?'manual':searching?`search:${currentSearch&&(search.data||search.failed)?'ready':'loading'}`:`browse:${recent.data||recent.failed?'ready':'loading'}`);
  const choose=(event:MusicEvent)=>{
    setSelected(event);setManual(false);setError(false);setStatus(event.date < new Date().toISOString().slice(0,10)?'attended':'going');
  };
  async function save(entry:Omit<ConcertAttendance,'id'>){
    if(pending)return;
    setPending(true);setError(false);
    try{
      const response=await fetch(CONCERT_ATTENDANCE_URL,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(entry)});
      if(!response.ok)throw new Error('save failed');
      invalidateJson(CONCERT_ATTENDANCE_URL);
      await cachedJson<ConcertAttendance[]>(CONCERT_ATTENDANCE_URL,{sensitive:true,force:true});
      showToast(copy.saved);goBack('catalog');
    }catch{setError(true);}
    finally{setPending(false);}
  }
  function saveManual(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const f=new FormData(e.currentTarget);
    void save({artist:String(f.get('artist')),venue:String(f.get('venue')),city:String(f.get('city')),show_date:String(f.get('date')),status});
  }
  const statusFields=<fieldset className={styles.status}><legend>{t('concertLog.status')}</legend>
    {(['going','attended'] as const).map(s=><label key={s}><input type="radio" name="status" checked={s===status} onChange={()=>setStatus(s)}/>{t(s==='going'?'concertLog.going':'concertLog.attended')}</label>)}
  </fieldset>;
  const listSection=(title:string,events:MusicEvent[])=>events.length>0&&<section className={styles.section}><h2>{title}</h2><div className={styles.list} data-motion-panel={concertMotion}>{events.map(e=><EventRow key={e.id} event={e} language={language} onSelect={()=>choose(e)}/>)}</div></section>;
  return <section className={styles.page}>
    <header className={styles.header}><BackButton language={language} onClick={()=>{if(selected||manual){setSelected(null);setManual(false);setError(false);}else goBack('catalog');}}/><div><h1>{copy.add}</h1><p>{copy.intro}</p></div></header>
    {selected?<section className={styles.confirm} data-motion-panel={concertMotion}><p className={styles.eyebrow}>{copy.selected}</p><h2>{selected.name}</h2><p>{eventDate(selected.date,language)} · {eventPlace(selected,language)||copy.noLocation}</p>
      {statusFields}<button className={styles.primary} disabled={pending} onClick={()=>void save({artist:selected.name.slice(0,120),venue:(selected.venue||'').slice(0,120),city:(selected.city||'').slice(0,120),show_date:selected.date,status})}>{pending?copy.saving:copy.save}</button>
    </section>:manual?<form className={styles.confirm} data-motion-panel={concertMotion} onSubmit={saveManual}><h2>{copy.manual}</h2>
      <label>{t('concertLog.artist')}<input className="field" name="artist" required maxLength={120}/></label>
      <label>{t('concertLog.date')}<input className="field" name="date" type="date" required min="1900-01-01" max="9999-12-31"/></label>
      <label>{t('concertLog.city')}<input className="field" name="city" maxLength={120}/></label>
      <label>{t('concertLog.venue')}<input className="field" name="venue" maxLength={120}/></label>
      {statusFields}<button type="submit" className={styles.primary} disabled={pending}>{pending?copy.saving:copy.save}</button>
    </form>:<>
      <div className={styles.search} data-motion-panel={concertMotion}><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input type="search" maxLength={120} value={query} onChange={e=>setQuery(e.target.value)} aria-label={copy.search} placeholder={copy.search}/></div>
      {searching?<>
        {(!currentSearch||(!search.data&&!search.failed))?<p role="status" className={styles.notice} data-motion-loading>{t('app.loading')}</p>:search.failed||search.data?.configured===false?<div className={styles.notice} role="status"><h2>{copy.unavailable}</h2><p>{copy.unavailableHelp}</p>{search.failed&&<button className="btn ghost" onClick={()=>void search.reload()}>{t('crash.retry')}</button>}</div>:results.length?listSection(copy.matches,results):<div className={styles.notice} role="status"><h2>{copy.noMatches}</h2><p>{copy.searchHelp}</p></div>}
      </>:<>
        {recent.failed||recent.data?.configured===false?<div className={styles.notice}><h2>{copy.unavailable}</h2><p>{copy.unavailableHelp}</p>{recent.failed&&<button className="btn ghost" onClick={()=>void recent.reload()}>{t('crash.retry')}</button>}</div>:recent.data?<>{listSection(copy.your,recent.data.items.filter(e=>e.kind==='concert'&&eventInTimeWindow(e,true)&&e.group==='yours').slice(0,12))}{listSection(copy.popular,recent.data.items.filter(e=>e.kind==='concert'&&eventInTimeWindow(e,true)&&e.group==='popular').slice(0,12))}{!recent.data.items.some(e=>e.kind==='concert'&&eventInTimeWindow(e,true))&&<p className={styles.notice}>{copy.noRecent}</p>}</>:<p className={styles.notice} role="status" data-motion-loading>{t('app.loading')}</p>}
        {upcoming.data?.configured&&listSection(copy.upcoming,upcoming.data.items.filter(e=>e.kind==='concert'&&eventInTimeWindow(e,false)).slice(0,12))}
      </>}
      <button className={styles.manual} onClick={()=>{setManual(true);setStatus('attended');setError(false);}}>{copy.manual} <span aria-hidden="true">＋</span></button>
      <p className={styles.source}>{copy.source}</p>
    </>}
    {error&&<p role="alert" className={styles.notice}>{t('concertLog.saveError')}</p>}
  </section>;
}

export function FestivalScreen(_props:{device:Device}){
  const {state,t,language,goBack}=useApp();
  const copy=eventCopy(language),id=state.viewingFestival;
  const detail=useCachedJson<{configured:boolean;event:MusicEvent|null}>(id?'/api/concerts?eventId='+encodeURIComponent(id):null);
  const festivalMotion=useMotionVariant(`${id}:${detail.data?'ready':detail.failed?'failed':'loading'}`);
  const event=detail.data?.event?.kind==='festival'?detail.data.event:null;
  return <section className={styles.page}>
    <header className={styles.header}><BackButton language={language} onClick={()=>goBack('catalog')}/><div><h1>{copy.festival}</h1></div></header>
    {!event ? <section className={styles.notice} role="status" data-motion-loading={!detail.failed&&!detail.data?true:undefined}><h2>{detail.failed||detail.data?copy.missing:t('app.loading')}</h2>{detail.failed&&<button className="btn ghost" onClick={()=>void detail.reload()}>{t('crash.retry')}</button>}</section>:<>
      <div className={styles.hero} data-motion-panel={festivalMotion}>
        {event.image&&<div className={styles.cover} style={{backgroundImage:'url('+JSON.stringify(event.image)+')'}}/>}
        <div className={styles.heroContent}><p className={styles.eyebrow}>{copy.festival}</p><h2>{event.name}</h2><p>{eventDate(event.date,language)}{event.endDate&&event.endDate!==event.date?' – '+eventDate(event.endDate,language):''}</p></div>
      </div>
      <section className={styles.confirm}><h2>{copy.where}</h2><p>{eventPlace(event,language)||copy.noLocation}</p>{event.url&&<a href={event.url} target="_blank" rel="noopener noreferrer" className={styles.primary}>{copy.tickets} ↗</a>}</section>
      <section className={styles.section}><h2>{copy.lineup}</h2>{event.lineup.length?<><ul className={styles.lineup}>{event.lineup.map(artist=><li key={artist}>{artist}</li>)}</ul><p className={styles.source}>{copy.lineupNote}</p></>:<p className={styles.notice}>{copy.lineupMissing}</p>}</section>
      <p className={styles.source}>{copy.source}</p>
    </>}
  </section>;
}
