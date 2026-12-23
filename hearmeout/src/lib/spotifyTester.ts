// Server-only allowlist; never use NEXT_PUBLIC_ or client-supplied identity.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function spotifyTesterAllowed(userId: string, value=process.env.HMO_SPOTIFY_TESTER_IDS ?? ''): boolean {
  const ids=value.split(',').map(id=>id.trim().toLowerCase());
  return ids.length<=3 && ids.every(id=>uuid.test(id)) && ids.includes(userId.toLowerCase());
}
