import { headers } from 'next/headers';
import { loadLanguage, pickLanguage } from '@/lib/i18n';
import { YearReviewPage } from '@/components/YearReview';
import { parseYearDesign } from '@/lib/yearDesign';

export const metadata = { title: 'Year in review · HearMeOut', robots: { index: false, follow: false } };

export default async function Page({ searchParams }: {
  searchParams: Promise<{ year?: string; user?: string; chapter?: string; design?: string }>;
}) {
  const params = await searchParams;
  const language = pickLanguage((await headers()).get('accept-language'));
  await loadLanguage(language);
  const year = /^20\d\d$/.test(params.year ?? '') ? Number(params.year) : undefined;
  const user = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(params.user ?? '') ? params.user : undefined;
  return <YearReviewPage language={language} year={year} user={user} chapter={params.chapter} design={parseYearDesign(params.design)} />;
}
