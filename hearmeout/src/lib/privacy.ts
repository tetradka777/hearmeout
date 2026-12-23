import type { SupabaseClient } from '@supabase/supabase-js';

// Only applied when creating a user. Missing preferences on reads still fail closed.
export const SIGNUP_PRIVACY = {
  is_open_profile: true,
  discoverable: true,
  public_reviews: true,
  ratings_visible: false,
  share_live: false,
} as const;

// The Settings → Privacy switches (users.ratings_visible / share_live /
// public_reviews / discoverable). Missing columns or nulls mean "off" — the
// same default /api/me reports.
export type PrivacyFlags = { ratingsVisible: boolean; shareLive: boolean; publicReviews: boolean };

export async function fetchPrivacy(admin: SupabaseClient, userIds: string[]): Promise<Map<string, PrivacyFlags>> {
  const map = new Map<string, PrivacyFlags>();
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return map;
  const { data } = await admin.from('users').select('id, ratings_visible, share_live, public_reviews').in('id', ids);
  for (const u of data || []) {
    map.set(u.id as string, {
      ratingsVisible: u.ratings_visible === true,
      shareLive: u.share_live === true,
      publicReviews: u.public_reviews === true,
    });
  }
  return map;
}

export const DEFAULT_PRIVACY: PrivacyFlags = { ratingsVisible: false, shareLive: false, publicReviews: false };
