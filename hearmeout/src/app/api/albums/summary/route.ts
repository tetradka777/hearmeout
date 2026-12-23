import { NextResponse } from 'next/server';
import { albumSummary } from '@/lib/albumSummary';

// Community averages contain public ratings only. The server coalesces
// reads; browsers must revalidate after a rating or privacy change.
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET() {
  try {
    return NextResponse.json(await albumSummary(), { headers });
  } catch {
    return NextResponse.json({ error: 'request_failed' }, { headers, status: 500 });
  }
}
