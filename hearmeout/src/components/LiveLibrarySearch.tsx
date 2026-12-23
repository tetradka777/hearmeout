'use client';

import { Loading } from './ui/Loading';
import { SearchSuggestions } from './SearchSuggestions';
import { resolveAlbum } from '@/lib/resolveAlbum';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ownerVersion } from '@/lib/cachedJson';
import { ArtistShelfCard } from './ui/SuperCards';
import { useApp } from '@/lib/AppContext';
import { searchLibrary, type LibrarySearchResult } from '@/lib/musicbrainz';

export function LiveLibrarySearch({ query, artists, records, empty, onSuggestion, suppressSuggestions }: { query: string; artists: boolean; records: boolean; empty: ReactNode; onSuggestion: (name: string) => void; suppressSuggestions: boolean }) {
  const { t, albums, openArtist, openAlbum, showToast } = useApp();
  const [result, setResult] = useState<LibrarySearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState<string | null>(null);
  const active = useRef(false);
  const opening = useRef(false);
  useLayoutEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

  const openGroup = async (title: string, artist: string, groupId: string) => {
    if (opening.current) return;
    const generation = ownerVersion();
    const stillCurrent = () => active.current && generation === ownerVersion();
    opening.current = true;
    setResolving(groupId);
    try {
      const result = await resolveAlbum(title, artist);
      if (!stillCurrent()) return;
      if (!result.id) { showToast(t(result.error === 'not_found' ? 'toast.albumOpenFailed' : 'toast.albumUnavailable')); return; }
      openAlbum(result.id);
    } catch {
      if (stillCurrent()) showToast(t('toast.albumUnavailable'));
    } finally {
      opening.current = false;
      if (stillCurrent()) setResolving(null);
    }
  };

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!artists && !records) return;
    const controller = new AbortController();
    let cancelled = false;
    const timer = setTimeout(() => {
      searchLibrary(query, controller.signal, { artists, records })
        .then((r) => {
          if (cancelled) return;
          // MusicBrainz placeholders ("[unknown]", "[no artist]") and artists
          // already in our catalog aren't "from the open library".
          const inCatalog = new Set(albums.map((a) => a.artist.toLowerCase()));
          const placeholder = (n: string) => /^\[.*\]$/.test(n.trim());
          const clean = {
            ...r,
            suggestions: r.suggestions.filter(name => !placeholder(name)),
            artists: r.artists.filter((a) => !placeholder(a.name) && !inCatalog.has(a.name.toLowerCase())),
            groups: r.groups.filter((g) => !placeholder(g.title) && !(g['artist-credit'] || []).some((c) => placeholder(c.name))),
          };
          if (r.partial && !clean.artists.length && !clean.groups.length) throw new Error('incomplete');
          setResult(clean);
          setError(r.partial ? t('liveSearch.error') : null);
          setLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          const isFileProtocol = typeof location !== 'undefined' && location.protocol === 'file:';
          setError(isFileProtocol ? t('liveSearch.fileProtocolError') : t('liveSearch.error'));
          setLoading(false);
          setResult(null);
        });
    }, 450);
    return () => { cancelled = true; controller.abort(); clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, t, retry, artists, records]);

  if (!artists && !records) return empty;
  if (loading) return <Loading shape={artists && !records ? "artist" : "search"} />;
  const names = artists ? result?.artists ?? [] : [];
  const releases = records ? result?.groups ?? [] : [];
  return <>
    {!suppressSuggestions && <SearchSuggestions names={result?.suggestions ?? []} onSelect={onSuggestion} />}
    {error && <div role="status" className="failure69"><p>{error}</p>
      <button className="btn" onClick={() => { setLoading(true); setRetry(n => n + 1); }}>{t('crash.retry')}</button>
    </div>}
    {!names.length && !releases.length ? !error && empty : <section>
      <h2>{t('discover.openLibraryHeading')}</h2>
      {names.length > 0 && <div className="artists69">
        {names.map(ar => <ArtistShelfCard key={ar.id} name={ar.name} sub={ar.type || t('liveSearch.artistType')} onClick={() => openArtist(ar.id, ar.name)} />)}
      </div>}
      {releases.length > 0 && <div className="records69">
        {releases.map(g => {
          const artist = (g['artist-credit'] || []).map(c => c.name).join(', ') || t('liveSearch.unknownArtist');
          const year = g['first-release-date']?.slice(0, 4);
          return <button className="record69" key={g.id} onClick={() => openGroup(g.title, artist, g.id)} aria-busy={resolving === g.id} disabled={resolving !== null}>
            <span className="letter69" aria-hidden="true">{g.title[0]}</span>
            <span className="g"><b>{g.title}</b><small>{artist}{year ? ` · ${year}` : ''}</small></span>
            {resolving === g.id ? <span className="search16-pending" role="status">{t('app.loading')}</span> : <i className="ic ic-chev" aria-hidden="true" />}
          </button>;
        })}
      </div>}
    </section>}
  </>;
}
