// Path parameters may come from older escaped share links. Invalid URI
// escapes are a missing resource, not a 500 or an unneeded database lookup.
export function publicHandleParam(handle: string): string | null {
  let raw: string;
  try { raw = decodeURIComponent(handle); } catch { return null; }
  const bare = raw.replace(/^@/, '');
  if (!bare || !/^[a-z\d\u0400-\u04ff_-]{1,64}$/i.test(bare)) return null;
  return `@${bare}`;
}

// A loose hyphen-count check can send a malformed UUID to Postgres and turn
// a dead invite into a 500. Match actual UUID shape or the newer invite code.
export function inviteLookupColumn(id: string): 'id' | 'invite_code' | null {
  if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return 'id';
  return /^[a-z\d]{6,32}$/i.test(id) ? 'invite_code' : null;
}