import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeMetadata, siteMetadata, siteSchema, SITE_URL, shareMetadata, publicPageMetadata } from './siteMeta';
import robots from '../app/robots';
import sitemap from '../app/sitemap';
import nextConfig from '../../next.config';
import { publicHandleParam, inviteLookupColumn } from './shareRouteParams';

test('homepage metadata uses stable self-canonical URL; layout defaults do not canonicalize child pages', () => {
  const root = siteMetadata('en');
  assert.equal(root.alternates?.canonical, undefined);
  assert.equal(root.openGraph?.url, undefined);
  const home = homeMetadata();
  assert.equal(home.alternates?.canonical, `${SITE_URL}/`);
  assert.equal(home.openGraph?.url, `${SITE_URL}/`);
  assert.equal(home.openGraph?.title, root.title);
});
test('sitemap contains only stable public canonical pages and robots permits them', () => {
  assert.deepEqual(sitemap(), [{ url: `${SITE_URL}/` }, {url: `${SITE_URL}/about`}]);
  const data = robots();
  assert.equal(data.sitemap, `${SITE_URL}/sitemap.xml`);
  assert.deepEqual(data.rules, {userAgent: '*', allow: '/', disallow: '/api/'});
});
test('share-only previews have matching OG and Twitter copy without canonicalizing users to home', () => {
  const result = shareMetadata('Shared profile', 'Music taste', '/u/abc', false);
  assert.equal(result.robots && typeof result.robots === 'object' && result.robots.index, false);
  assert.equal(result.openGraph?.url, `${SITE_URL}/u/abc`);
  assert.equal(result.openGraph?.title, 'Shared profile');
  assert.equal(result.twitter?.title, 'Shared profile');
  assert.equal(result.alternates?.canonical, undefined);
});
test('search directives exclude private, invitation, year recap, draft legal, offline and auth/deep link responses', async () => {
  const headers = await nextConfig.headers!();
  const routes = headers.filter(rule => rule.headers.some(h => h.key === 'X-Robots-Tag' && h.value.includes('noindex')));
  for (const source of ['/u/:path*', '/invite/:path*', '/year-in-review', '/legal/:path*', '/offline.html', '/api/:path*']) assert.ok(routes.some(r => r.source === source), source);
  for (const key of ['auth', 'screen', 'code']) assert.ok(routes.some(r => r.source === '/' && r.has?.some(h => h.type === 'query' && h.key === key)), key);
  assert.ok(!routes.some(r => r.source === '/:path*' || (r.source === '/' && !r.has)));
});
test('site structured data describes the real website only', () => {
  assert.deepEqual(siteSchema(), { '@context': 'https://schema.org', '@type': 'WebSite', name: 'HearMeOut', url: `${SITE_URL}/` });
});

test('public informational pages get their own canonical, title, description and social metadata', () => {
  const result = publicPageMetadata('About HearMeOut', 'A music journal', '/about');
  assert.equal(result.alternates?.canonical, `${SITE_URL}/about`);
  assert.equal(result.openGraph?.url, `${SITE_URL}/about`);
  assert.equal(result.openGraph?.title, 'About HearMeOut');
  assert.equal(result.twitter?.description, 'A music journal');
});

test('valid legacy and current share parameters resolve; malformed links stop before any query', () => {
  assert.equal(publicHandleParam('bob_2'), '@bob_2');
  assert.equal(publicHandleParam('%40bob_2'), '@bob_2');
  assert.equal(publicHandleParam('%E0%A0'), null);
  assert.equal(publicHandleParam(''), null);
  assert.equal(publicHandleParam('bad/name'), null);
  assert.equal(inviteLookupColumn('12345678-1234-1234-1234-123456789012'), 'id');
  assert.equal(inviteLookupColumn('aabbcc'), 'invite_code');
  assert.equal(inviteLookupColumn('-'.repeat(36)), null);
  assert.equal(inviteLookupColumn('!'), null);
});