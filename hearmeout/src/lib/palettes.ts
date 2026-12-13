// The colours you can pick (2026-10-28: one colour each, tokens.css --pick;
// the ids are the old palettes' and stay as saved on accounts). `id` matches
// the `data-palette` value in src/styles/tokens.css exactly.
export type PaletteId =
  | 'lemons' | 'idea' | 'bloom' | 'autumn' | 'rude-olive' | 'periwinkle'
  | 'moss' | 'forest' | 'sky' | 'coffee' | 'tangerine' | 'acid' | 'grape' | 'cherry';

export type Design = 'cream-pop' | 'toxic';
export type Mode = 'light' | 'dark' | 'system';
export type TimeFormat = '24' | '12';
export type WeekStart = 'mon' | 'sun';

export type PaletteInfo = { id: PaletteId; name: string; group: 'classic' | 'neon' };

export const PALETTES: PaletteInfo[] = [
  { id: 'acid', name: 'green', group: 'classic' },
  { id: 'sky', name: 'blue', group: 'classic' },
  { id: 'lemons', name: 'amber', group: 'classic' },
  { id: 'bloom', name: 'violet', group: 'classic' },
  { id: 'idea', name: 'pink', group: 'classic' },
  { id: 'moss', name: 'teal', group: 'classic' },
];

export const DEFAULT_PALETTE: PaletteId = 'acid';
export function normalizePalette(value: unknown): PaletteId {
  if (typeof value === 'string' && isPaletteId(value)) return value;
  return DEFAULT_PALETTE;
}
export const DEFAULT_DESIGN: Design = 'cream-pop';
export const DEFAULT_MODE: Mode = 'light';

export function isPaletteId(v: string): v is PaletteId {
  return PALETTES.some((p) => p.id === v);
}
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
