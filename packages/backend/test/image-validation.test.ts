import { PayloadTooLargeError } from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import {
  imageContentType,
  maximumImageBytes,
  readImage,
} from '../src/media/image-validation';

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
  let cancelled = false;
  const input = {
    method: 'PUT',
    duplex: 'half',
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(maximumImageBytes + 1));
      },
      cancel() {
        cancelled = true;
      },
    }),
  };
  const request = new Request('http://localhost/image', input);
  await expect(readImage(request)).rejects.toThrow(PayloadTooLargeError);
  expect(request.body?.locked).toBe(false);
  expect(cancelled).toBe(false);
  await request.body?.cancel();
});
it('rejects oversized declared bodies and preserves a small upload', async () => {
  const oversized = new Request('http://localhost/image', {
    method: 'PUT',
    headers: { 'content-length': String(maximumImageBytes + 1) },
    body: 'x',
  });
  await expect(readImage(oversized)).rejects.toThrow(PayloadTooLargeError);
  expect(oversized.bodyUsed).toBe(false);
  const data = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(
    await readImage(
      new Request('http://localhost/image', { method: 'PUT', body: data }),
    ),
  ).toEqual(data);
});
