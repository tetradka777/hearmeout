'use client';
import { useApp } from '@/lib/AppContext';
export function SearchSuggestions({names, onSelect}: {names: readonly string[]; onSelect: (name: string) => void}) {
  const {t} = useApp();
  if (!names.length) return null;
  return <section className="search14suggestions" aria-label={t('discover.didYouMean')}>
    <h2>{t('discover.didYouMean')}</h2>
    <div>{names.map(name => <button key={name} type="button" onClick={() => onSelect(name)}>{name}<span aria-hidden="true">↗</span></button>)}</div>
  </section>;
}