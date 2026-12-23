import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/siteMeta';

export default function sitemap(): MetadataRoute.Sitemap {
  // Stable published landing pages only: no user data, drafts or fake dates.
  return [{ url: `${SITE_URL}/` }, { url: `${SITE_URL}/about` }];
}