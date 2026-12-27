// Editorial selection only. Update this list when the owner adds or removes
// an artist; never supplement it with provider recommendations or fan counts.
// Keep the verified artist identity, not only the name (namesakes exist).
export const PINNED: readonly { name: string; id: string }[] = [
  { name: 'Miley', id: '2HyX28Qfseedl5InpM6g63' },
  { name: 'waterproof goldstar', id: '0XJvFR4C2esBAZYIWt8oAQ' },
  { name: 'earfzilla', id: '65SDZetBIC5qK27DoJUx0f' },
  { name: 'Tiffany Day', id: '5D5Qbe1lf3aMnLsPSzXItu' },
  { name: 'Pittkiid', id: '3We5jBxbarjQ4vEACWXFQO' },
  { name: 'ONDA ANDAR', id: '2gGvBjb55mnnbQO2gNQSLo' },
  { name: 'campthehills', id: '01Xh6d2xRTGEpxZw0Khyrs' },
  { name: 'the sound chalk makes', id: '4uiFRdH1ESOicHwBuTbsY5' },
  { name: 'ear', id: '3bABCGLkFvjnNIKHvPVHDG' },
  { name: 'Feng', id: '278vNvolx8H3sQJ2hgOMnh' },
  { name: 'Аудиовирусы', id: '56t5rHCYsl5CnurNcLNySY' },
  { name: 'Veronica Everheart', id: '0NSLJ2nRp4Nk4G0wCz6XYL' },
  { name: 'Платина', id: '4TzGOY9RpErzedN02w8Boh' },
  { name: 'Jim Legxacy', id: '7IrBqZo6diq3hV3GpUhrs2' },
];

// Older installed clients still expect the two fields. Never expose the
// former cached automatic ranking, even when those old cache rows exist.
export type RisingResponse = { pinned: { name: string; id: string; photo: null }[]; rising: never[] };

export function risingArtists(): RisingResponse {
  return { pinned: PINNED.map(({ name, id }) => ({ name, id, photo: null })), rising: [] };
}
