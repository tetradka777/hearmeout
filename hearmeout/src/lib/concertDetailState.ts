export function concertDetailState(data: { configured: boolean } | null, failed: boolean, shows: number) {
  if (!data) return failed ? 'failed' : 'loading';
  if (!data.configured) return 'unavailable';
  return shows > 0 ? 'shows' : 'empty';
}
