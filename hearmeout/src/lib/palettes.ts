export type PaletteId =
  | 'lemons' | 'idea' | 'bloom' | 'autumn' | 'rude-olive' | 'periwinkle'
  | 'moss' | 'forest' | 'sky' | 'coffee' | 'tangerine' | 'acid' | 'grape' | 'cherry';

export type Design = 'cream-pop' | 'toxic';
export type Mode = 'light' | 'dark' | 'system';
export type TimeFormat = '24' | '12';
export type WeekStart = 'mon' | 'sun';

export const DEFAULT_PALETTE: PaletteId = 'acid';
export const DEFAULT_DESIGN: Design = 'cream-pop';
export const DEFAULT_MODE: Mode = 'light';

export function isDesign(v: string): v is Design {
  return v === 'cream-pop' || v === 'toxic';
}
export function isMode(v: string): v is Mode {
  return v === 'light' || v === 'dark' || v === 'system';
}

// Resolves "system" against the OS preference; call only on the client.
export function resolveMode(mode: Mode): 'light' | 'dark' {
  if (mode !== 'system') return mode;
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}
