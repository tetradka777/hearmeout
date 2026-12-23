import type { RecapData, RecapTrackRef } from '@/lib/types';
import type { Language, TranslationKey } from '@/lib/i18n';

export type YearSound = Pick<RecapTrackRef, 'title' | 'artist' | 'albumId'>;
export type YearEntry = { title: string; caption: string; cover?: string | null; track?: YearSound | null; weight?: number };
export type YearChapter = {
  id: string; label: string; style: 'pulse' | 'ink' | 'glow';
  value?: string; caption?: string; track?: YearSound | null; entries?: YearEntry[];
};
export type YearSceneProps = {
  data: RecapData; chapter: YearChapter | undefined; chapters: YearChapter[]; year: number; index: number;
  hasViewed: boolean; language: Language; peak: number; clipChoice: number | null;
  number: (n: number) => string; month: (i: number, style?: 'long' | 'short') => string;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  open: (id: string) => void; selectClip: (i: number) => void;
};
