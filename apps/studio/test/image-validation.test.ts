import { PayloadTooLargeError } from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import {
  imageContentType,
  maximumImageBytes,
  readImage,
} from '../src/server/image-validation';

it('detects supported image signatures rather than trusting a filename or MIME header', () => {
  expect(
    imageContentType(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])),
  ).toBe('image/png');
  expect(imageContentType(new Uint8Array([255, 216, 255, 224]))).toBe(
    'image/jpeg',
  );
  expect(imageContentType(new TextEncoder().encode('RIFF0000WEBP'))).toBe(
    'image/webp',
  );
  expect(
    imageContentType(new TextEncoder().encode('<svg onload="alert(1)"></svg>')),
  ).toBeNull();
  expect(imageContentType(new Uint8Array())).toBeNull();
});
it('bounds uploads even when Content-Length is absent', async () => {
  const request = new Request('http://localhost/image', {
    method: 'PUT',
    body: new Uint8Array(maximumImageBytes + 1),
  });
  await expect(readImage(request)).rejects.toThrow(PayloadTooLargeError);
});
it('rejects oversized declared bodies and preserves a small upload', async () => {
  await expect(
    readImage(
      new Request('http://localhost/image', {
        method: 'PUT',
        headers: { 'content-length': String(maximumImageBytes + 1) },
        body: 'x',
      }),
    ),
  ).rejects.toThrow(PayloadTooLargeError);
  const data = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(
    await readImage(
      new Request('http://localhost/image', { method: 'PUT', body: data }),
    ),
  ).toEqual(data);
});
