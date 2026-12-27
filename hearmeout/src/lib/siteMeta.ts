import type { Metadata } from 'next';

// Link preview (Open Graph / Twitter) for the site: ready-made 1200×630
// image in public/ (og-en.png), in English: the site is English-only.

export const SITE_URL = 'https://hearmeoutt.art';

export type PreviewLang = 'en';

const COPY = {
  en: {
    title: 'HearMeOut — rate albums and compare taste with friends',
    description: 'Rate albums, compare music taste with friends, and keep a listen-later list.',
    alt: 'HearMeOut: rate albums, compare taste with friends',
    image: '/og-en.png',
    locale: 'en_US',
  },
} as const;

export function previewLang(_acceptLanguage: string | null): PreviewLang {
  return 'en';
}

export function previewImages(lang: PreviewLang) {
  const c = COPY[lang];
  return {
    og: [{ url: c.image, width: 1200, height: 630, alt: c.alt, type: 'image/png' }],
    twitter: [{ url: c.image, alt: c.alt }],
  };
}

export function siteMetadata(lang: PreviewLang): Metadata {
  const c = COPY[lang];
  const images = previewImages(lang);
  return {
    metadataBase: new URL(SITE_URL),
    title: c.title,
    description: c.description,
    // Installed to an iPhone home screen: opens full-screen like an app.
    icons: {
      icon: [{ url: '/brand/red-loop-black-favicon.png', sizes: '48x48', type: 'image/png' }],
      apple: [{ url: '/brand/red-loop-black-touch.png', sizes: '180x180', type: 'image/png' }],
    },
    appleWebApp: { capable: true, title: 'HearMeOut', statusBarStyle: 'black-translucent' },
    openGraph: {
      type: 'website',
      siteName: 'HearMeOut',
      title: c.title,
      description: c.description,
      locale: c.locale,
      images: images.og,
    },
    twitter: {
      card: 'summary_large_image',
      title: c.title,
      description: c.description,
      images: images.twitter,
    },
  };
}

// Canonical and OG URL belong only to the route that owns them.
export function homeMetadata(): Metadata {
  const base = siteMetadata('en');
  return { alternates: { canonical: `${SITE_URL}/` }, openGraph: { ...base.openGraph, url: `${SITE_URL}/` } };
}

// Open profiles remain deliberately shareable, but not indexed as landing pages.
export function shareMetadata(title: string, description: string, path: string, genericImage = true): Metadata {
  const images = previewImages('en');
  return {
    title, description, robots: { index: false, follow: false },
    openGraph: { type: 'website', siteName: 'HearMeOut', url: new URL(path, SITE_URL).href, title, description, ...(genericImage ? { images: images.og } : {}) },
    twitter: { card: 'summary_large_image', title, description, images: images.twitter },
  };
}

export function siteSchema() {
  return { '@context': 'https://schema.org', '@type': 'WebSite', name: 'HearMeOut', url: `${SITE_URL}/` };
}

// A real anonymous content page is self-canonical and has its own preview.
export function publicPageMetadata(title: string, description: string, path: string): Metadata {
  const base = siteMetadata('en');
  const url = new URL(path, SITE_URL).href;
  return { title, description, alternates: { canonical: url }, openGraph: { ...base.openGraph, title, description, url }, twitter: { ...base.twitter, title, description } };
}