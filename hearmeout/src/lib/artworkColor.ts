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
export function artworkSurface(pixels: Uint8ClampedArray): string | null {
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
  // Keep the relative lightness of pale and dark covers with room for cream text.
  const surfaceLightness = Math.min(.48, .33 + sourceLightness * .17);
  if (!dominant.weight) return surfaceHex(surfaceLightness, 0, 0);
  const a = dominant.a / dominant.weight;
  const b = dominant.b / dominant.weight;
  const chromaScale = Math.min(1, .155 / Math.hypot(a, b));
  return surfaceHex(surfaceLightness, a * chromaScale, b * chromaScale);
}

export function artworkChrome(surface: string | null): string {
  if (surface === null || !/^#[0-9a-f]{6}$/i.test(surface)) return '#191817';
  const rgb = [1, 3, 5].map(index => linear[parseInt(surface.slice(index, index + 2), 16)]);
  const { lightness, a, b } = toLab(rgb[0], rgb[1], rgb[2]);
  return surfaceHex(lightness * .69, a * .72, b * .72);
}
