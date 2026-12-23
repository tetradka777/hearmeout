export type MusicEvent = {
  id: string; date: string; endDate: string | null; time: string | null; name: string;
  kind: 'concert' | 'festival'; venue: string | null; city: string | null; country: string | null;
  url: string | null; image: string | null; lineup: string[];
};
export type TmAttraction = {
  id: string; name: string; externalLinks?: { spotify?: { url?: string }[] };
  classifications?: TmClassification[]; images?: { url: string; ratio?: string; width?: number }[];
};
type TmClassification = {
  segment?: {name?: string}; genre?: {name?: string}; subGenre?: {name?: string};
  type?: {name?: string}; subType?: {name?: string};
};
export type TmEvent = {
  id: string; name: string; url?: string; classifications?: TmClassification[];
  dates?: { start?: { localDate?: string; localTime?: string }; end?: { localDate?: string }; status?: { code?: string } };
  images?: { url: string; ratio?: string; width?: number }[];
  _embedded?: { venues?: { name?: string; city?: { name?: string }; country?: { countryCode?: string } }[]; attractions?: TmAttraction[] };
};

const festival = /\bfestivals?\b|\bfest\b|\bcoachella\b|\blollapalooza\b|\bbonnaroo\b|\bglastonbury\b|\bprimavera sound\b|\boutside lands\b|\brolling loud\b|\btomorrowland\b|\bboiler room festival\b/i;
const accessory = /\bparking\b|\bshuttle\b|\bupgrade\b|\bvoucher\b|\badd[- ]on\b|\bhotel package\b|\bvip package\b|\bcamping pass\b|\bafterparty\b/i;
function classificationNames(c: TmClassification) {
  return [c.segment?.name,c.genre?.name,c.subGenre?.name,c.type?.name,c.subType?.name].filter(Boolean).join(' ');
}
const validDate=(date?: string): date is string=>!!date && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date+'T00:00:00Z')) && new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;
export function isFestivalName(name: string) { return festival.test(name); }
const https = (s?:string):string|null => { try { const u=new URL(s||''); return u.protocol==='https:' ? u.href : null; } catch { return null; } };
export function normalizeMusicEvent(e: TmEvent): MusicEvent | null {
  if (!e.id || !e.name || accessory.test(e.name) || !validDate(e.dates?.start?.localDate) || /cancelled|canceled|postponed/i.test(e.dates?.status?.code||'')) return null;
  const classifications = e.classifications || [];
  const musical = classifications.some(c => c.segment?.name?.toLowerCase() === 'music');
  if (!musical) return null;
  const acts = e._embedded?.attractions || [];
  const kind=festival.test(e.name) || classifications.some(c=>festival.test(classificationNames(c))) || acts.some(a=>festival.test(a.name) || a.classifications?.some(c=>festival.test(classificationNames(c)))) ? 'festival' : 'concert';
  const date=e.dates!.start!.localDate!;
  const endDate=validDate(e.dates?.end?.localDate) && e.dates.end.localDate >= date ? e.dates.end.localDate : null;
  const venue=e._embedded?.venues?.[0];
  const lineup=[...new Set(acts.filter(a=>a.name && !festival.test(a.name) && !accessory.test(a.name) && !(kind==='festival' && (a.name.trim().toLowerCase()===e.name.trim().toLowerCase()||(a.classifications||[]).some(c=>festival.test(classificationNames(c))))) && (!(a.classifications||[]).some(c=>c.segment?.name)||!!a.classifications?.some(c=>c.segment?.name?.toLowerCase()==='music'))).map(a=>a.name))];
  const img=(e.images||[]).filter(i=>https(i.url) && (i.width||0)>=300).sort((a,b)=>Math.abs((a.width||0)-640)-Math.abs((b.width||0)-640))[0];
  return {id:e.id,date,endDate,time:e.dates?.start?.localTime||null,name:e.name,kind,venue:venue?.name||null,city:venue?.city?.name||null,country:venue?.country?.countryCode||null,url:https(e.url),image:https(img?.url),lineup};
}
export function eventInTimeWindow(event:Pick<MusicEvent,'date'|'kind'|'endDate'>,recent:boolean,now=new Date()):boolean {
  const today=now.toISOString().slice(0,10);
  const from=new Date(now.getTime()-45*86400000).toISOString().slice(0,10);
  // A multi-day festival that has not ended is still upcoming/ongoing.
  const day=event.kind==='festival'&&event.endDate?event.endDate:event.date;
  return recent?day>=from&&day<today:day>=today;
}
export function eventTimeWindow(recent: boolean, now = new Date()): Record<string,string> {
  const midnight=Date.parse(now.toISOString().slice(0,10)+'T00:00:00Z');
  const format=(ms:number)=>new Date(ms).toISOString().replace(/\.\d{3}Z$/,'Z');
  // Buffer UTC boundaries by a day to retain events' local calendar dates;
  // classify the returned localDate separately, including today as upcoming.
  return recent ? {startDateTime:format(midnight-46*86400000),endDateTime:format(midnight+86400000)} : {startDateTime:format(midnight-86400000)};
}