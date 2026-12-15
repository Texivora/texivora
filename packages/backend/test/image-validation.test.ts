import { PayloadTooLargeError } from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import {
  imageContentType,
  imageDimensions,
  maximumAssetBytes,
  maximumImageBytes,
  readImage,
} from '../src/media/image-validation';
import { assetName } from '../src/private/http';

// The smallest headers that say how large an image is.
function pngHeader(width: number, height: number) {
  const bytes = new Uint8Array(33);
  const view = new DataView(bytes.buffer);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  view.setUint32(8, 13);
  bytes.set(new TextEncoder().encode('IHDR'), 12);
  view.setUint32(16, width);
  view.setUint32(20, height);

  return bytes;
}

function gifHeader(width: number, height: number) {
  const bytes = new Uint8Array(13);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode('GIF89a'));
  view.setUint16(6, width, true);
  view.setUint16(8, height, true);

  return bytes;
}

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

it('accepts GIFs in the asset library only', () => {
  const gif = gifHeader(4, 3);

  expect(imageContentType(gif, 'asset')).toBe('image/gif');
  expect(imageContentType(gif)).toBeNull();
  expect(imageContentType(pngHeader(1, 1), 'asset')).toBe('image/png');
  expect(
    imageContentType(new TextEncoder().encode('<svg></svg>'), 'asset'),
  ).toBeNull();
});

it('reads how large an image is from its header', () => {
  expect(imageDimensions(pngHeader(1200, 800))).toEqual({
    width: 1200,
    height: 800,
  });
  expect(imageDimensions(gifHeader(4, 3))).toEqual({ width: 4, height: 3 });
  expect(imageDimensions(new Uint8Array([137, 80, 78, 71]))).toBeNull();
});

it('bounds asset uploads at their own limit', async () => {
  const request = (size: number) =>
    new Request('http://localhost/assets', {
      method: 'POST',
      body: new Uint8Array(size),
    });

  expect(
    (await readImage(request(maximumImageBytes + 1), maximumAssetBytes)).length,
  ).toBe(maximumImageBytes + 1);
  await expect(
    readImage(request(maximumAssetBytes + 1), maximumAssetBytes),
  ).rejects.toThrow(PayloadTooLargeError);
});

it('names an asset after its file, without the extension', () => {
  expect(assetName('Team photo.final.jpg')).toBe('Team photo.final');
  expect(assetName('  \u0007logo.png ')).toBe('logo');
  expect(assetName('.png')).toBe('Image');
  expect(assetName(null)).toBe('Image');
  expect(assetName(`${'a'.repeat(200)}.png`)).toHaveLength(120);
});
