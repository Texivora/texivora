import { expect, it } from 'vite-plus/test';
import { fontStack, pageFontFamily, usedFonts } from './fonts';

it('writes only the names of fonts into CSS', () => {
  expect(fontStack('Source Serif 4, serif')).toBe('"Source Serif 4", serif');
  expect(fontStack('sans-serif')).toBe('sans-serif');

  for (const family of ['A"}body{', 'A;b', 'A, B', 'url(x)', '']) {
    expect(pageFontFamily.safeParse(family).success).toBe(false);
  }
});

it('finds the fonts of elements, also those of other sizes and states', () => {
  const nodes = [
    { appearance: { fontFamily: 'Lora, serif' } },
    { overrides: { compact: { appearance: { fontFamily: 'Arial' } } } },
    { text: 'fontFamily', appearance: { fontFamily: 'Lora, serif' } },
  ];

  expect(usedFonts({ nodes })).toEqual(['Lora, serif', 'Arial']);
});
