import test from 'node:test';
import assert from 'node:assert/strict';
import { artworkBlurMaterial, artworkBlurSecondary, artworkCaptionTone, artworkChrome, artworkMaterial, artworkSurface, extractArtworkColors } from './artworkColor';
import { recapColors } from './recapTone';

function swatch(colors: [number, number, number, number][]) {
  return artworkSurface(new Uint8ClampedArray(colors.flat()))!;
}

function luminance(hex: string) {
  const values = [1, 3, 5].map(i => {
    const s = parseInt(hex.slice(i, i + 2), 16) / 255;
    return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
  });
  return .2126 * values[0] + .7152 * values[1] + .0722 * values[2];
}

const ratio = (foreground: string, background: string) =>
  (luminance(foreground) + .05) / (luminance(background) + .05);

function compositeOverExtreme(surface: string, opacity: number, extreme: number) {
  return '#' + [1, 3, 5].map(i => {
    const channel = parseInt(surface.slice(i, i + 2), 16);
    return Math.round(channel * opacity + extreme * (1 - opacity)).toString(16).padStart(2, '0');
  }).join('');
}

test('dominant complementary hues remain colourful rather than averaging to grey', () => {
  const red: [number, number, number, number] = [224, 52, 48, 255];
  const cyan: [number, number, number, number] = [31, 205, 196, 255];
  assert.equal(swatch([red, red, red, cyan]), swatch([red]));
});

test('neutral artwork, small details and transparent pixels do not create an artificial hue', () => {
  const grey: [number, number, number, number] = [141, 141, 141, 255];
  const neutral = swatch([grey]);
  assert.match(neutral, /^#([0-9a-f]{2})\1\1$/);
  assert.equal(swatch([...Array(20).fill(grey), [255, 40, 20, 255]]), neutral);
  assert.equal(swatch([grey, [255, 40, 20, 0]]), neutral);
  assert.equal(artworkSurface(new Uint8ClampedArray([255, 0, 0, 0])), null);
  assert(luminance(swatch([[255, 255, 255, 255]])) > luminance(swatch([[0, 0, 0, 255]])));
});

test('pastels, saturated artwork and recap tones have room for cream text', () => {
  const colors: [number, number, number, number][] = [
    [255, 0, 0, 255], [0, 63, 255, 255], [0, 255, 0, 255], [124, 56, 215, 255],
    [255, 225, 0, 255], [251, 100, 177, 255], [232, 198, 211, 255], [255, 255, 255, 255],
  ];
  for (const color of colors) {
    const surface = swatch([color]);
    assert.match(surface, /^#[0-9a-f]{6}$/);
    assert(ratio('#EEE5D6', surface) >= 4.5, surface);
    assert(luminance(artworkChrome(surface)) < luminance(surface));
  }
  for (const genre of ['Rock', 'Hip-Hop', 'Electronic', 'R&B', 'Pop', 'Latin', 'other']) {
    const [surface, deep] = recapColors({ topGenres: [{ genre, pct: 100 }], topArtists: [] });
    assert(ratio('#EEE5D6', surface) >= 4.5, genre);
    assert(luminance(deep) < luminance(surface));
  }
});

test('adaptive materials keep light covers light and maintain contrast in both surfaces', () => {
  const warm = [255, 215, 136, 255];
  const pastel = [247, 188, 216, 255];
  const black = [12, 12, 12, 255];
  const samples = [warm, pastel, black];
  for (const r of [0, 64, 128, 192, 255]) {
    for (const g of [0, 64, 128, 192, 255]) {
      for (const b of [0, 64, 128, 192, 255]) samples.push([r, g, b, 255]);
    }
  }
  for (const sample of samples) {
    const extracted = extractArtworkColors(new Uint8ClampedArray(sample))!;
    const { surface, inset, text, secondary } = artworkMaterial(extracted.surface);
    for (const fg of [text, secondary]) {
      for (const bg of [surface, inset]) {
        assert(Math.max(ratio(fg, bg), ratio(bg, fg)) >= 4.5, `${sample}: ${fg} on ${bg}`);
      }
    }
    // A black or white pixel under the cover blur bounds every other blend.
    const recap = artworkBlurMaterial(surface);
    const reveal = recap.opacity;
    assert(reveal >= .18, `${sample}: blurred artwork remains visible`);
    for (const extreme of [0, 255]) {
      const composite = compositeOverExtreme(recap.surface, 1 - reveal, extreme);
      assert(Math.max(ratio(recap.text, composite), ratio(composite, recap.text)) >= 4.5, `${sample}: recap over ${extreme}`);
      const supportingText = artworkBlurSecondary(recap);
      assert(Math.max(ratio(supportingText, composite), ratio(composite, supportingText)) >= 4.5, `${sample}: secondary over ${extreme}`);
    }
    // The local caption reaches 80% tint before any type starts.
    const caption = compositeOverExtreme(artworkCaptionTone(extracted.source), .80, 255);
    assert(ratio('#D4CABC', caption) >= 4.5, `${sample}: caption over white`);
  }
  for (const sample of [warm, pastel]) {
    const { surface, legacy } = extractArtworkColors(new Uint8ClampedArray(sample))!;
    assert(luminance(surface) > .45);
    assert(luminance(legacy) < .16);
  }
  const neutral = extractArtworkColors(new Uint8ClampedArray(black))!.surface;
  assert.match(neutral, /^#([0-9a-f]{2})\1\1$/);
  assert(luminance(neutral) < .03);
  for (const extreme of ['#FFFFFF', '#C4FCF5', '#000000']) {
    const { inset, text } = artworkMaterial(extreme);
    assert.match(inset, /^#[0-9a-f]{6}$/);
    assert(Math.max(ratio(text, inset), ratio(inset, text)) >= 4.5);
  }
});

test('page chrome stays neutral without a usable colour', () => {
  for (const value of [null, '', '#fff', 'invalid']) assert.equal(artworkChrome(value), '#000000');
  for (const grey of ['#000000', '#434343', '#787878']) {
    assert.match(artworkChrome(grey), /^#([0-9a-f]{2})\1\1$/);
  }
});

test('cream type stays readable above sampled page colours and a white highlight', () => {
  // Bound the photo layer (.61 for albums and .53 for artists) with margin.
  for (const r of [0, 64, 128, 192, 255]) for (const g of [0, 64, 128, 192, 255]) {
    for (const b of [0, 64, 128, 192, 255]) {
      const sample = extractArtworkColors(new Uint8ClampedArray([r, g, b, 255]))!;
      const merged = compositeOverExtreme(artworkChrome(sample.legacy), .37, Math.ceil(255 * .46));
      assert(ratio('#fff7ea', merged) >= 4.5, merged);
    }
  }
});

test('music headers separate chromatic samples from greys without changing their dominant channel', () => {
  for (const [red, green, blue] of [
    [232, 23, 36], [240, 124, 10], [23, 87, 224], [20, 168, 45], [142, 42, 199], [244, 190, 224],
  ]) {
    const { legacy } = extractArtworkColors(new Uint8ClampedArray([red, green, blue, 255]))!;
    const header = artworkChrome(legacy);
    const channels = [1, 3, 5].map(i => parseInt(header.slice(i, i + 2), 16));
    assert.equal(channels.indexOf(Math.max(...channels)), [red, green, blue].indexOf(Math.max(red, green, blue)));
    assert(luminance(header) > luminance(artworkChrome('#545454')));
    assert(ratio('#fff7ea', header) >= 4.5);
  }
  const grey = extractArtworkColors(new Uint8ClampedArray([149, 157, 150, 255, 146, 154, 149, 255]))!;
  assert.match(artworkChrome(grey.legacy), /^#([0-9a-f]{2})\1\1$/);
});
