type Lab = { lightness: number; a: number; b: number };
type LinearRgb = [number, number, number];

const linear = Array.from({ length: 256 }, (_, value) => {
  const channel = value / 255;
  return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
});

function toLab(r: number, g: number, b: number): Lab {
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return {
    lightness: .2104542553 * l + .793617785 * m - .0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + .4505937099 * s,
    b: .0259040371 * l + .7827717662 * m - .808675766 * s,
  };
}

function toLinearRgb(lightness: number, a: number, b: number): LinearRgb {
  const l = (lightness + .3963377774 * a + .2158037573 * b) ** 3;
  const m = (lightness - .1055613458 * a - .0638541728 * b) ** 3;
  const s = (lightness - .0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
    -.0041960863 * l - .7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb: LinearRgb) => rgb.every(channel => channel >= 0 && channel <= 1);

function surfaceHex(lightness: number, a: number, b: number): string {
  let rgb = toLinearRgb(lightness, a, b);
  if (!inGamut(rgb)) {
    // At fixed lightness and hue, reduce chroma to the edge of sRGB.
    let low = 0;
    let high = 1;
    rgb = toLinearRgb(lightness, 0, 0);
    for (let step = 0; step < 12; step++) {
      const fraction = (low + high) / 2;
      const candidate = toLinearRgb(lightness, a * fraction, b * fraction);
      if (inGamut(candidate)) {
        low = fraction;
        rgb = candidate;
      } else {
        high = fraction;
      }
    }
  }
  return '#' + rgb.map(channel => {
    const encoded = channel <= .0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - .055;
    return Math.round(encoded * 255).toString(16).padStart(2, '0');
  }).join('');
}

const HUE_BINS = 24;

// Select an area of the image in OKLab before averaging. Complementary hues
// never cancel each other, and a tiny coloured detail can't tint a grey cover.
export function extractArtworkColors(pixels: Uint8ClampedArray) {
  const bins = Array.from({ length: HUE_BINS }, () => ({ area: 0, weight: 0, lightness: 0, a: 0, b: 0 }));
  let area = 0;
  let lightness = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const alpha = pixels[i + 3] / 255;
    if (alpha < .16) continue;
    const lab = toLab(linear[pixels[i]], linear[pixels[i + 1]], linear[pixels[i + 2]]);
    area += alpha;
    lightness += alpha * lab.lightness;
    const chroma = Math.hypot(lab.a, lab.b);
    if (chroma < .022) continue;
    const angle = Math.atan2(lab.b, lab.a) / (Math.PI * 2);
    const bin = bins[Math.floor((angle + 1) * HUE_BINS) % HUE_BINS];
    const weight = alpha * Math.min(.13, chroma);
    bin.area += alpha;
    bin.weight += weight;
    bin.lightness += lab.lightness * weight;
    bin.a += lab.a * weight;
    bin.b += lab.b * weight;
  }
  if (!area) return null;

  let dominant = { area: 0, weight: 0, lightness: 0, a: 0, b: 0 };
  for (let i = 0; i < HUE_BINS; i++) {
    const combined = { ...bins[i] };
    for (const neighbor of [bins[(i + 1) % HUE_BINS], bins[(i + HUE_BINS - 1) % HUE_BINS]]) {
      combined.area += neighbor.area;
      combined.weight += neighbor.weight;
      combined.lightness += neighbor.lightness;
      combined.a += neighbor.a;
      combined.b += neighbor.b;
    }
    if (combined.area >= area * .10 && combined.weight > dominant.weight) dominant = combined;
  }
  const sourceLightness = dominant.weight ? dominant.lightness / dominant.weight : lightness / area;
  const a = dominant.weight ? dominant.a / dominant.weight : 0;
  const b = dominant.weight ? dominant.b / dominant.weight : 0;
  const legacyScale = Math.min(1, .155 / Math.hypot(a, b));
  // Keep the existing dark grade for consumers that still use cream text.
  const legacy = surfaceHex(Math.min(.48, .33 + sourceLightness * .17), a * legacyScale, b * legacyScale);
  // A soft shoulder at each end keeps near-black and near-white covers separate
  // from page chrome while leaving the source hue and relative lightness intact.
  const surface = surfaceHex(.18 + sourceLightness * .76, a * .88, b * .88);
  return { source: surfaceHex(sourceLightness, a, b), legacy, surface };
}

export function artworkSurface(pixels: Uint8ClampedArray): string | null {
  return extractArtworkColors(pixels)?.legacy ?? null;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => linear[parseInt(hex.slice(i, i + 2), 16)]);
  return .2126 * r + .7152 * g + .0722 * b;
}

function contrast(a: string, b: string): number {
  const x = luminance(a) + .05, y = luminance(b) + .05;
  return Math.max(x, y) / Math.min(x, y);
}

export function artworkMaterial(surface: string) {
  const lightInk = '#FFFAF1';
  const darkInk = '#10100F';
  // The warm inks are preferred. A neutral endpoint covers the small range
  // in which neither warm ink reaches 4.5:1.
  const ink = contrast(darkInk, surface) >= contrast(lightInk, surface) ? darkInk : lightInk;
  const text = contrast(ink, surface) >= 4.5 ? ink : luminance(surface) >= .179 ? '#000000' : '#FFFFFF';
  const darkText = text === darkInk || text === '#000000';
  const rgb = [1, 3, 5].map(i => linear[parseInt(surface.slice(i, i + 2), 16)]);
  const { lightness, a, b } = toLab(rgb[0], rgb[1], rgb[2]);
  // Move the inset away from the ink, so it remains legible with the same pair.
  const insetLightness = Math.min(.99, Math.max(.02, lightness + (darkText ? .055 : -.055)));
  const inset = surfaceHex(insetLightness, a, b);
  const textLab = darkText ? .15 : .97;
  const soft = surfaceHex(textLab + (lightness - textLab) * .19, a * .18, b * .18);
  const secondary = Math.min(contrast(soft, surface), contrast(soft, inset)) >= 4.5 ? soft : text;
  return { surface, inset, text, secondary, darkText };
}

export function artworkBlurOpacity(surface: string, ink: string): number {
  const extreme = luminance(ink) < luminance(surface) ? 0 : 255;
  const base = [1, 3, 5].map(i => parseInt(surface.slice(i, i + 2), 16));
  // Every image pixel falls between the two sRGB endpoints. Bound the blend
  // against the endpoint that drives the surface toward the selected ink.
  for (let percent = 45; percent > 0; percent--) {
    const composite = '#' + base.map(channel =>
      Math.round(channel + (extreme - channel) * percent / 100).toString(16).padStart(2, '0')
    ).join('');
    if (contrast(ink, composite) >= 4.55) return percent / 100;
  }
  return 0;
}

export function artworkBlurMaterial(surface: string) {
  const base = artworkMaterial(surface);
  const opacity = artworkBlurOpacity(surface, base.text);
  if (opacity >= .18) return { ...base, opacity };
  const [r, g, b] = [1, 3, 5].map(i => linear[parseInt(surface.slice(i, i + 2), 16)]);
  const lab = toLab(r, g, b);
  // Midtones near the ink-switch boundary leave no room for any layering.
  // Move only as far as needed along the original hue to reveal the artwork.
  for (let step = 1; step <= 12; step++) {
    const lightness = lab.lightness + (base.darkText ? 1 : -1) * step * .01;
    const candidate = artworkMaterial(surfaceHex(lightness, lab.a, lab.b));
    const opacity = artworkBlurOpacity(candidate.surface, candidate.text);
    if (opacity >= .18) return { ...candidate, opacity };
  }
  return { ...base, opacity };
}

export function artworkBlurSecondary(material: ReturnType<typeof artworkBlurMaterial>): string {
  return artworkBlurOpacity(material.surface, material.secondary) >= material.opacity ? material.secondary : material.text;
}

export function artworkCaptionTone(surface: string): string {
  const [r, g, b] = [1, 3, 5].map(i => linear[parseInt(surface.slice(i, i + 2), 16)]);
  const lab = toLab(r, g, b);
  return surfaceHex(.29, lab.a * .72, lab.b * .72);
}

// Curated solids sampled from the Visual Reset references. Artwork blur still
// uses the source hue and its own contrast-bounded compositing.
export const editorialPalette = {
  lime: '#ADC60E', orange: '#D8915B', yellow: '#FDF100', amber: '#D2BA8A',
  coral: '#EC583C', red: '#F11A46', pink: '#D6A8B5', purple: '#C99BB7',
  blue: '#3462E9', mutedBlue: '#6275AD', teal: '#338BA3', green: '#0D7F1F',
  olive: '#9AB00D', sand: '#EADDCD',
};

function hexLab(hex: string) {
  return toLab(linear[parseInt(hex.slice(1, 3), 16)], linear[parseInt(hex.slice(3, 5), 16)], linear[parseInt(hex.slice(5, 7), 16)]);
}

const editorialSwatches = Object.values(editorialPalette).map(surface => ({ surface, lab: hexLab(surface) }));

export function editorialArtworkMaterial(source: string) {
  const lab = hexLab(source);
  if (Math.hypot(lab.a, lab.b) < .035) return artworkMaterial(source);
  const distance = (candidate: Lab) => (candidate.lightness - lab.lightness) ** 2 * .18
    + (candidate.a - lab.a) ** 2 + (candidate.b - lab.b) ** 2;
  const nearest = editorialSwatches.reduce((best, swatch) => distance(swatch.lab) < distance(best.lab) ? swatch : best);
  return artworkMaterial(nearest.surface);
}

export function editorialBlurMaterial(source: string) {
  const lab = hexLab(source);
  const lightness = Math.min(.38, Math.max(.22, lab.lightness * .57));
  return artworkBlurMaterial(surfaceHex(lightness, lab.a * .84, lab.b * .84));
}

export function artworkChrome(surface: string | null): string {
  if (surface === null || !/^#[0-9a-f]{6}$/i.test(surface)) return '#191817';
  const rgb = [1, 3, 5].map(index => linear[parseInt(surface.slice(index, index + 2), 16)]);
  const { lightness, a, b } = toLab(rgb[0], rgb[1], rgb[2]);
  return surfaceHex(lightness * .69, a * .72, b * .72);
}
