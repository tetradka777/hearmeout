import test from 'node:test';
import assert from 'node:assert/strict';
import { artworkChrome, artworkSurface } from './artworkColor';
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
