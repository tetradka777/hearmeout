import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getCurrentUserId } from '@/lib/identity';
import { clearAlbumSummary } from '@/lib/albumSummary';
import { forgetFeed } from '@/lib/feedMemo';
import { albumRatingWrite } from '@/lib/securityInput';

export async function POST(request: NextRequest) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'not_registered' }, { status: 401 });

  const raw = await request.json().catch(() => null);
  const input = albumRatingWrite(raw);
  const queueOnly = raw?.queueOnly === true;
  if (!input) return NextResponse.json({ error: 'invalid_payload' }, { status: 400 });
  const { albumId, stars, review, tags, reviewVisibility, publishLegacy } = input;

  const admin = supabaseAdmin();
  if (queueOnly) {
    // Atomically create an unrated score. A different browser may have rated
    // this album after the queue was fetched; never overwrite that review.
    if(review || tags.length || publishLegacy || reviewVisibility !== 'public') return NextResponse.json({error:'invalid_queue_rating'},{status:400});
    const { error } = await admin.from('ratings').insert({user_id:userId,album_id:albumId,stars,review:null,tags:[],is_private:false,review_visibility:'public',previous_stars:null});
    if(error) return NextResponse.json({error:error.code === '23505' ? 'already_rated' : 'request_failed'},{status:error.code === '23505' ? 409 : 500});
    clearAlbumSummary();
    forgetFeed(userId);
    return NextResponse.json({ok:true});
  }

  // A revision ("3.5 -> 4.5" in history) only exists once a *different*
  // score replaces an existing one — the very first rating of an album has
  // no previous score, and re-saving the same score isn't a revision.
  const { data: existing, error: existingError } = await admin.from('ratings').select('stars,is_private').eq('user_id', userId).eq('album_id', albumId).maybeSingle();
  if (existingError) return NextResponse.json({error:'request_failed'},{status:500});
  if (existing?.is_private !== false && existing && !publishLegacy) return NextResponse.json({error:'confirm_public_score'},{status:409});
  const scoreChanged = existing != null && Number(existing.stars) !== stars;
  const keepPreviousOnNoChange = existing != null && !scoreChanged;
  const previousStars = scoreChanged ? existing!.stars : null;

  const { error } = await admin
    .from('ratings')
    .upsert(
      {
        user_id: userId,
        album_id: albumId,
        stars,
        review,
        tags,
        is_private: false,
        review_visibility: reviewVisibility,
        // Only overwrite previous_stars when the score actually changed —
        // editing just the review/tags shouldn't erase an earlier revision.
        ...(keepPreviousOnNoChange ? {} : { previous_stars: previousStars }),
      },
      { onConflict: 'user_id,album_id' }
    );
  if (error) return NextResponse.json({ error: 'request_failed' }, { status: 500 });
  // The community averages change: everyone's next read is fresh.
  clearAlbumSummary();
  forgetFeed(userId);
  return NextResponse.json({ ok: true });
}
