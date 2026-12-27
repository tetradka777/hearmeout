import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/identity';
import { risingArtists } from '@/lib/risingArtists';
import { upstreamErrorResponse } from '@/lib/upstreamError';

// Legacy endpoint for installed clients: only the editorial picks. No provider
// requests, no automatic rankings, no reading previously stored rankings.
export async function GET() {
  if (!(await getCurrentUserId())) return NextResponse.json({ error: 'not_registered' }, { status: 401 });
  try {
    return NextResponse.json(risingArtists(), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    return upstreamErrorResponse(err, '/api/rising');
  }
}
