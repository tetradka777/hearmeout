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
  { name: 'Sir Soylok', id: '3rtbbQD20qZWKIac2W0GHH' },
  { name: 'cardinparis', id: '0MdhEdVT1sVKRI91df4yNo' },
  { name: 'Oxis', id: '3b3mTvNu2TQcbJSKrvsOYb' },
  { name: 'daine', id: '4lyCoxLN0aW7nJy5rec0tG' },
  { name: 'Bassvictim', id: '7f8ydynRRnrJBqWxevKLcM' },
  { name: 'Chrome Is Everything', id: '79AwwYDFXk6xJLx9Z39mug' },
  { name: 'people.', id: '5RtRJTDvMmzsPc0ooZRQDO' },
  { name: 'if i was a pony', id: '3t3zwTenPUimx09zxB0hRA' },
  { name: 'saesh', id: '1oTqW8kCCFPQ9fbMYZuMU6' },
  { name: 'Babe Dylan', id: '0xd16ai4mtpBCnoaAHCw1a' },
  { name: 'The Avalanches', id: '3C8RpaI3Go0yFF9whvKoED' },
  { name: 'Frost Children', id: '6R1kfr0GIWnwxY4zW11Vag' },
  { name: 'underscores', id: '7HfUJxeVTgrvhk0eWHFzV7' },
];

// Older installed clients still expect the two fields. Never expose the
// former cached automatic ranking, even when those old cache rows exist.
export type RisingResponse = { pinned: { name: string; id: string; photo: null }[]; rising: never[] };

export function risingArtists(): RisingResponse {
  return { pinned: PINNED.map(({ name, id }) => ({ name, id, photo: null })), rising: [] };
}
