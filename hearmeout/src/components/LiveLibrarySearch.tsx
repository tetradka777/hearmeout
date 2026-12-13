'use client';

import { resolveAlbum } from '@/lib/resolveAlbum';

import { MascotIcon } from './redesign/icons';
import { useEffect, useState } from 'react';
import { ArtistAvatar } from './ui/ArtistName';
import { useApp } from '@/lib/AppContext';
import { searchLibrary, type LibraryArtist, type LibraryReleaseGroup } from '@/lib/musicbrainz';

export function LiveLibrarySearch({ query, onResult, quietError }: { query: string; onResult?: (status: 'results' | 'empty' | 'unavailable') => void; quietError?: boolean }) {
  const { t, albums, openArtist, openAlbum, showToast } = useApp();
  const [result, setResult] = useState<{ artists: LibraryArtist[]; groups: LibraryReleaseGroup[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState<string | null>(null);

  const openGroup = async (title: string, artist: string, groupId: string) => {
    if (resolving) return;
    setResolving(groupId);
    try {
      const result = await resolveAlbum(title, artist);
      if (!result.id) { showToast(t(result.error === 'not_found' ? 'toast.albumOpenFailed' : 'toast.albumUnavailable')); return; }
      openAlbum(result.id);
    } catch {
      showToast(t('toast.albumUnavailable'));
    } finally {
      setResolving(null);
    }
  };

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);
    const timer = setTimeout(() => {
      searchLibrary(query, controller.signal)
        .then((r) => {
          if (cancelled) return;
          // MusicBrainz placeholders ("[unknown]", "[no artist]") and artists
          // already in our catalog aren't "from the open library".
          const inCatalog = new Set(albums.map((a) => a.artist.toLowerCase()));
          const placeholder = (n: string) => /^\[.*\]$/.test(n.trim());
          const clean = {
            artists: r.artists.filter((a) => !placeholder(a.name) && !inCatalog.has(a.name.toLowerCase())),
            groups: r.groups.filter((g) => !placeholder(g.title) && !(g['artist-credit'] || []).some((c) => placeholder(c.name))),
          };
          if (r.partial && !clean.artists.length && !clean.groups.length) throw new Error('incomplete');
          setResult(clean);
          setError(r.partial ? t('liveSearch.error') : null);
          setLoading(false);
          onResult?.(clean.artists.length || clean.groups.length ? 'results' : 'empty');
        })
        .catch(() => {
          if (cancelled) return;
          const isFileProtocol = typeof location !== 'undefined' && location.protocol === 'file:';
          setError(isFileProtocol ? t('liveSearch.fileProtocolError') : t('liveSearch.error'));
          setLoading(false);
          setResult(null);
          onResult?.('unavailable');
        });
    }, 450);
    return () => { cancelled = true; controller.abort(); clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, t, retry]);

  if (loading) return <p className="muted" style={{ fontWeight: 600 }}>{t('liveSearch.searching', { query })}</p>;
  const notice = error && !quietError && <div role="status" className="notice47"><MascotIcon /><p>{error}</p><button className="btn" onClick={() => setRetry(n => n + 1)}>{t("crash.retry")}</button></div>;
  if (error && !result) return notice;
  if (!result || (!result.artists.length && !result.groups.length)) {
    return null;
  }

  // discoverHtml() "From the open library": one soft tile of rows — letter dot,
  // name, "type · details" and an "open library" tag.
  return (
    <section>
      <h2>{t('discover.openLibraryHeading')}</h2>
      <div className="tile t-soft2">
      {notice}
      {result.artists.map((ar) => (
        <button className="row" key={ar.id} onClick={() => openArtist(ar.id, ar.name)}>
          <ArtistAvatar name={ar.name} size={44} />
          <span className="g"><b>{ar.name}</b><small className="muted" style={{ fontWeight: 600 }}>{t('liveSearch.artistType')}{ar.type ? ` · ${ar.type}` : ''}</small></span>
          <span className="tag">{t('liveSearch.openLibraryTag')}</span>
        </button>
      ))}
      {result.groups.map((g) => {
        const artist = (g['artist-credit'] || []).map((c) => c.name).join(', ') || t('liveSearch.unknownArtist');
        const year = g['first-release-date'] ? g['first-release-date'].slice(0, 4) : '';
        return (
          <button className="row" key={g.id} onClick={() => openGroup(g.title, artist, g.id)} style={{ opacity: resolving === g.id ? 0.6 : 1 }}>
            <span className="dot">{g.title[0]}</span>
            <span className="g"><b>{g.title}</b><small className="muted" style={{ fontWeight: 600 }}>{t('liveSearch.albumType')} · {artist}{year ? ` · ${year}` : ''}</small></span>
            <span className="tag">{t('liveSearch.openLibraryTag')}</span>
          </button>
        );
      })}
      </div>
    </section>
  );
}
