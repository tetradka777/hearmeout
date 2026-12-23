export type YearDesign = 'thermal' | 'retro';

export function parseYearDesign(value: unknown): YearDesign {
  return value === 'retro' ? 'retro' : 'thermal';
}

export function yearPosterFilename(year: number, design: YearDesign, chapter: string): string {
  return 'hearmeout-' + year + '-' + design + '-' + chapter + '.png';
}

export function normalizeYearPosterText(value: string): string {
  return value.replace(/\s+/gu, ' ').trim();
}
