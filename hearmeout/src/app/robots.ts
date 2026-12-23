import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/siteMeta';

export default function robots(): MetadataRoute.Robots {
  return {
    // Share/draft pages must be crawlable so their noindex can be read.
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}