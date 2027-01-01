import { expect, it } from 'vite-plus/test';
import { allowsToolFile } from '../src/media/tool-files';

it('recognizes supported images and UTF-8 text by their bytes', () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DAwMDAwAAADQEB/pVY9iEAAAAASUVORK5CYII=',
    'base64',
  );
  const text = new TextEncoder().encode('Résumé\nSecond line\t.');
  const pdf = new TextEncoder().encode('%PDF-1.7\n');

  expect(allowsToolFile(['image/*'], png, null)).toBe(true);
  expect(allowsToolFile(['image/*'], text, 'file.png')).toBe(false);
  expect(allowsToolFile(['text/*'], text, null)).toBe(true);
  expect(allowsToolFile(['text/*'], png, null)).toBe(false);
  expect(allowsToolFile(['text/*'], pdf, null)).toBe(false);
  expect(allowsToolFile(['text/*'], new Uint8Array([0]), null)).toBe(false);
});
