'use client';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useApp } from '@/lib/AppContext';
import { useMotionDismiss } from '@/lib/useMotionDismiss';
import { ownerVersion } from '@/lib/cachedJson';
import { rankShelfAlbums } from '@/lib/albumShelfSearch';
import { searchLibrary, type LibraryReleaseGroup } from '@/lib/musicbrainz';
import { resolveAlbum } from '@/lib/resolveAlbum';
import type { ShelfEntry, ShelfFormat, ShelfPage } from '@/lib/albumShelf';
import { CoverArt } from './ui/CoverArt';
import styles from './Shelf.module.css';

const CHANGE = 'hmo:shelf-changed';
const formats: ShelfFormat[] = ['vinyl', 'cd', 'cassette', 'other'];
const formatKey = { vinyl: 'shelf.vinyl', cd: 'shelf.cd', cassette: 'shelf.cassette', other: 'shelf.other' } as const;

type Choice = { id: string; title: string; artist?: string; cover?: string };
type EditorState = { choice?: Choice; item?: ShelfEntry | null };
const choiceFor = (item: ShelfEntry): Choice => ({ id: item.albumId, title: item.title, artist: item.artist, cover: item.cover ?? undefined });
function announceChange() { window.dispatchEvent(new Event(CHANGE)); }

function ShelfIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="4" width="13.5" height="16" rx="1.5"/><path d="M17 7h3.5v13H17"/><circle cx="10.25" cy="12" r="3.5"/><circle cx="10.25" cy="12" r=".6" fill="currentColor" stroke="none"/></svg>;
}

// A modal makes it clear the person is declaring a physical copy, rather
// than silently toggling a digital bookmark. Search is album-only.
function ShelfEditor({ initial, close }: { initial: EditorState; close: () => void }) {
  const { t, albums, liveAlbums, spotifyCovers, showToast, showScreen, me } = useApp();
  const dialog = useRef<HTMLDialogElement>(null);
  const dismiss = useMotionDismiss(dialog, close);
  const titleId = useId();
  const [selected, setSelected] = useState(initial.choice);
  const [existing, setExisting] = useState(initial.item ?? null);
  const [format, setFormat] = useState<ShelfFormat>(initial.item?.format ?? 'vinyl');
  const [query, setQuery] = useState('');
  const [remote, setRemote] = useState<{ query: string; groups: LibraryReleaseGroup[]; failed: boolean } | null>(null);
  const [resolving, setResolving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    const d = dialog.current;
    d?.showModal();
    return () => { alive.current = false; if (d?.open) d.close(); };
  }, []);
  const local = useMemo(() => rankShelfAlbums([...albums, ...Object.values(liveAlbums)], query), [albums, liveAlbums, query]);
  useEffect(() => {
    if (selected || query.trim().length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchLibrary(query, controller.signal, { artists: false, records: true }).then(result => {
        if (!controller.signal.aborted) setRemote({ query, groups: result.groups.filter(g => !!g.title && !!g['artist-credit']?.length), failed: result.partial });
      }).catch(() => { if (!controller.signal.aborted) setRemote({ query, groups: [], failed: true }); });
    }, 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, selected]);
  const remoteGroups = remote?.query === query ? remote.groups.filter(g => !local.some(a => a.title.toLowerCase() === g.title.toLowerCase()
    && a.artist.toLowerCase() === g['artist-credit']?.map(c => c.name).join(', ').toLowerCase())) : [];
  async function pick(choice: Choice, external = false) {
    if (resolving || busy) return;
    const generation = ownerVersion();
    const live = () => alive.current && generation === ownerVersion();
    setError(false); setResolving(choice.id);
    try {
      if (external) {
        const result = await resolveAlbum(choice.title, choice.artist ?? '');
        if (!result.id) throw new Error('not_found');
        choice = { ...choice, id: result.id };
      }
      const res = await fetch('/api/shelf?albumId=' + encodeURIComponent(choice.id), { cache: 'no-store' });
      if (!res.ok) throw new Error('shelf read failed');
      const payload = await res.json() as { item: ShelfEntry | null };
      if (!live()) return;
      setExisting(payload.item);
      setFormat(payload.item?.format ?? 'vinyl');
      setSelected(payload.item ? choiceFor(payload.item) : choice);
    } catch { if (live()) setError(true); }
    finally { if (live()) setResolving(null); }
  }
  async function save(event?: FormEvent, removing = false) {
    event?.preventDefault();
    if (!selected || busy || !me) return;
    const generation = ownerVersion(), live = () => alive.current && generation === ownerVersion();
    setBusy(true); setError(false);
    try {
      const res = await fetch(removing ? '/api/shelf?albumId=' + encodeURIComponent(selected.id) : '/api/shelf', {
        method: removing ? 'DELETE' : 'PUT',
        ...(removing ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ albumId: selected.id, format }) }),
      });
      if (!res.ok) throw new Error('shelf_write_failed');
      if (!live()) return;
      announceChange();
      showToast(t(removing ? 'shelf.removed' : 'shelf.added'));
      dismiss();
    } catch { if (live()) setError(true); }
    finally { if (live()) setBusy(false); }
  }
  const heading = selected ? (existing ? 'shelf.edit' : 'shelf.add') : 'shelf.search';
  return <dialog className={styles.dialog} ref={dialog} aria-labelledby={titleId}
    onCancel={e => { e.preventDefault(); if (!busy) dismiss(); }}
    onClick={e => { if (e.target === e.currentTarget && !busy) dismiss(); }}>
    <div className={styles.dialogInner}>
      <div className={styles.dialogHead}><h2 id={titleId}>{t(heading)}</h2><button className={styles.close} type="button" disabled={busy} onClick={dismiss} aria-label={t('shelf.cancel')}>×</button></div>
      {selected ? <form onSubmit={save} className={styles.form}>
        <div className={styles.selected}><CoverArt url={selected.cover} fallbackLetter={selected.title[0] || '?'} className={styles.selectedCover} px={92} /><div><b>{selected.title}</b>{selected.artist && <small>{selected.artist}</small>}</div></div>
        <fieldset className={styles.formats} disabled={busy}><legend>{t('shelf.chooseFormat')}</legend>{formats.map(f => <label key={f} className={format === f ? styles.selectedFormat : ''}>
          <input type="radio" name="shelf-format" value={f} checked={format === f} onChange={() => setFormat(f)} /><span>{t(formatKey[f])}</span>
        </label>)}</fieldset>
        {error && <p className={styles.error} role="alert">{t('shelf.writeFailed')}</p>}
        <button type="submit" className="btn" disabled={busy} aria-busy={busy}>{t(existing ? 'shelf.save' : 'shelf.add')}</button>
        {existing && <button className="btn ghost" type="button" disabled={busy} onClick={() => void save(undefined, true)}>{t('shelf.remove')}</button>}
      </form> : <>
        <label className={styles.searchLabel}><span>{t('shelf.searchHint')}</span><input type="search" maxLength={70} value={query} onChange={e => { setError(false); setQuery(e.target.value); }} disabled={!!resolving} placeholder={t('shelf.search')} /></label>
        <div className={styles.options}>
          {local.map(a => <button type="button" key={a.id} onClick={() => void pick({ id:a.id,title:a.title,artist:a.artist,cover:spotifyCovers[a.id] || a.cover })} disabled={!!resolving}>
            <CoverArt url={spotifyCovers[a.id] || a.cover} fallbackLetter={a.title[0]} className={styles.optionCover} px={46} /><span><b>{a.title}</b><small>{a.artist}{a.year ? ' · ' + a.year : ''}</small></span><i className="ic ic-chev" aria-hidden="true"/>
          </button>)}
          {remoteGroups.map(g => <button type="button" key={g.id} onClick={() => void pick({id:g.id,title:g.title,artist:g['artist-credit']?.map(c=>c.name).join(', ')},true)} disabled={!!resolving}>
            <span className={styles.optionPlaceholder} aria-hidden="true">{g.title[0]}</span><span><b>{g.title}</b><small>{g['artist-credit']?.map(c=>c.name).join(', ')}{g['first-release-date'] ? ' · ' + g['first-release-date'].slice(0,4) : ''}</small></span><i className="ic ic-chev" aria-hidden="true"/>
          </button>)}
          {(resolving || (query.trim().length >= 3 && remote?.query !== query)) && <p role="status">{t('app.loading')}</p>}
          {!local.length && !remoteGroups.length && !resolving && (query.trim().length < 3 || remote?.query === query) && <p>{t('shelf.noResults')}</p>}
        </div>
        {(error || remote?.query === query && remote.failed) && <p role="status" className={styles.error}>{t('shelf.error')}</p>}
        <button className="btn ghost" disabled={!!resolving} type="button" onClick={() => { close(); showScreen('discover'); }}>{t('shelf.discover')}</button>
      </>}
    </div>
  </dialog>;
}

// Album detail action rechecks status on each album/account visit, and opens an
// explicit format picker. No update is issued without a user action.
export function ShelfAlbumButton({ albumId, title }: { albumId: string; title: string }) {
  const { t, me, albums, liveAlbums, spotifyCovers, state } = useApp();
  const [editor, setEditor] = useState<{ key: string; initial: EditorState } | null>(null);
  const [reload, setReload] = useState(0);
  const key = me?.id + ':' + albumId;
  const [result, setResult] = useState<{ key: string; item: ShelfEntry | null; error?: boolean } | null>(null);
  const accountId = me?.id;
  useEffect(() => {
    const update = () => setReload(x=>x+1);
    window.addEventListener(CHANGE, update);
    return () => window.removeEventListener(CHANGE, update);
  }, []);
  useEffect(() => {
    if (!accountId || state.activeScreen !== 'rate') return;
    const controller = new AbortController(), generation = ownerVersion();
    fetch('/api/shelf?albumId=' + encodeURIComponent(albumId), { signal: controller.signal, cache: 'no-store' })
      .then(async res => {
        if (!res.ok) throw Error('shelf read');
        return await res.json() as { item: ShelfEntry | null };
      }).then(p => { if (!controller.signal.aborted && generation === ownerVersion()) setResult({ key, item: p.item }); })
      .catch(() => { if (!controller.signal.aborted && generation === ownerVersion()) setResult({key,item:null,error:true}); });
    return () => controller.abort();
  }, [albumId, accountId, key, state.activeScreen, reload]);
  if (!accountId) return null;
  const value = result?.key === key ? result : null;
  const item = value?.item ?? null;
  const label = t(value?.error ? 'shelf.retry' : item ? 'shelf.edit' : 'shelf.add');
  const album = liveAlbums[albumId] ?? albums.find(a => a.id === albumId);
  return <>
    <button type="button" className={['album15-icon',styles.albumButton,item ? 'on' : ''].join(' ')}
      title={label} aria-label={label} aria-pressed={!!item} aria-busy={!value} disabled={!value}
      onClick={() => value?.error ? setReload(x=>x+1) : setEditor({ key, initial: { choice: item ? choiceFor(item) : {id:albumId,title,artist:album?.artist,cover:spotifyCovers[albumId] || album?.cover}, item } })}>
      <ShelfIcon />
    </button>
    {editor?.key === key && state.activeScreen === 'rate' && <ShelfEditor key={key} initial={editor.initial} close={() => setEditor(null)} />}
  </>;
}

export function ShelfView({ ownerId, active = true }: { ownerId?: string; active?: boolean }) {
  const { t, me, openAlbum } = useApp();
  const owner = ownerId ?? me?.id;
  const own = !!me && owner === me.id;
  const relationship = me?.friends.some(f=>f.id===owner);
  const key = me?.id + ':' + owner + ':' + relationship;
  const [editor, setEditor] = useState<{ key: string; initial: EditorState } | null>(null);
  const [reload, setReload] = useState(0);
  const [from, setFrom] = useState(0);
  const [result, setResult] = useState<{ key: string; page: ShelfPage; error?: 'private' | 'other'; from: number } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageError, setPageError] = useState(false);
  const displayed = result?.key === key ? result : null;
  useEffect(() => {
    const reset = () => { setFrom(0); setReload(x=>x+1); };
    window.addEventListener(CHANGE, reset);
    window.addEventListener('focus', reset);
    return () => { window.removeEventListener(CHANGE, reset); window.removeEventListener('focus', reset); };
  }, []);
  useEffect(() => {
    if (!active || !owner || !me?.id) return;
    const controller = new AbortController(), generation = ownerVersion();
    const current = () => !controller.signal.aborted && generation === ownerVersion();
    fetch('/api/shelf?' + new URLSearchParams({userId:owner,from:String(from)}), { cache: 'no-store', signal: controller.signal })
      .then(async res => {
        if (res.status === 403) throw Error('private');
        if (!res.ok) throw Error('other');
        return await res.json() as ShelfPage;
      }).then(page => {
        if (!current()) return;
        setResult(prev => ({ key, from, page: from > 0 && prev?.key === key && prev.from < from
          ? { ...page, items: [...new Map([...prev.page.items, ...page.items].map(i=>[i.albumId,i])).values()] } : page }));
        setPageError(false); setLoadingMore(false);
      }).catch((e: Error) => {
        if (!current()) return;
        if (e.message === 'private' || from === 0) setResult({ key, from:0, page:{items:[],total:0,next:null},error:e.message==='private'?'private':'other' });
        else setPageError(true);
        setLoadingMore(false);
      });
    return () => controller.abort();
  }, [key, owner, me?.id, active, relationship, from, reload]);
  const page = displayed?.page;
  const denied = displayed?.error === 'private';
  return <section className={styles.section} aria-label={t('shelf.title')}>
    <header className={styles.head}><div><h2>{t('shelf.title')}</h2>{page && !displayed?.error && <p>{t('shelf.count',{n:page.total})}</p>}</div>
      {own && <button className="btn" onClick={()=>setEditor({key,initial:{}})}><span aria-hidden="true">+</span> {t('shelf.add')}</button>}</header>
    {!displayed ? <p className={styles.state} role="status">{t('shelf.loading')}</p>
      : displayed.error ? <div className={styles.state} role="status"><p>{t(denied ? 'shelf.noAccess' : 'shelf.error')}</p>{!denied && <button className="btn ghost" onClick={()=>{setFrom(0); setReload(x=>x+1);}}>{t('shelf.retry')}</button>}</div>
      : !page?.items.length ? <div className={styles.empty}><ShelfIcon/><h3>{t(own ? 'shelf.emptyTitle' : 'shelf.emptyShared')}</h3>{own && <p>{t('shelf.emptyBody')}</p>}</div>
      : <><div className={styles.grid}>{page.items.map(item => <article className={styles.record} key={item.albumId}>
        <button type="button" className={styles.recordLink} onClick={()=>openAlbum(item.albumId)} aria-label={t('shelf.open',{title:item.title})}>
          <CoverArt url={item.cover ?? undefined} fallbackLetter={item.title[0] || '?'} className={styles.cover} px={180}/>
          <b className={styles.recordTitle}>{item.title}</b><small className={styles.artist}>{item.artist}</small>
        </button>
        <div className={styles.recordFoot}><span>{t(formatKey[item.format])}</span>{own && <button className={styles.edit} type="button" aria-label={t('shelf.edit') + ': ' + item.title} onClick={()=>setEditor({key,initial:{choice:choiceFor(item),item}})}>···</button>}</div>
      </article>)}</div>
      {pageError && <p role="alert">{t('shelf.error')}</p>}
      {page.next !== null && <button type="button" className="btn ghost" aria-busy={loadingMore} disabled={loadingMore} onClick={()=>{setLoadingMore(true); if (from === page.next) setReload(x=>x+1); else setFrom(page.next!);}}>{t(pageError ? 'shelf.retry' : 'shelf.more')}</button>}</>}
    {editor?.key === key && own && active && <ShelfEditor key={key} initial={editor.initial} close={()=>setEditor(null)} />}
  </section>;
}
