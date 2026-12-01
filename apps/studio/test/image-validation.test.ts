import { PayloadTooLargeError } from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import {
  maximumWorkspaceImageBytes,
  readWorkspaceImage,
  workspaceImageContentType,
} from '../src/server/image-validation';

it('detects supported image signatures rather than trusting a filename or MIME header', () => {
  expect(
    workspaceImageContentType(
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    ),
  ).toBe('image/png');
  expect(workspaceImageContentType(new Uint8Array([255, 216, 255, 224]))).toBe(
    'image/jpeg',
  );
  expect(
    workspaceImageContentType(new TextEncoder().encode('RIFF0000WEBP')),
  ).toBe('image/webp');
  expect(
    workspaceImageContentType(
      new TextEncoder().encode('<svg onload="alert(1)"></svg>'),
    ),
  ).toBeNull();
  expect(workspaceImageContentType(new Uint8Array())).toBeNull();
});
it('bounds uploads even when Content-Length is absent', async () => {
  const request = new Request('http://localhost/image', {
    method: 'PUT',
    body: new Uint8Array(maximumWorkspaceImageBytes + 1),
  });
  await expect(readWorkspaceImage(request)).rejects.toThrow(
    PayloadTooLargeError,
  );
});
it('rejects oversized declared bodies and preserves a small upload', async () => {
  await expect(
    readWorkspaceImage(
      new Request('http://localhost/image', {
        method: 'PUT',
        headers: { 'content-length': String(maximumWorkspaceImageBytes + 1) },
        body: 'x',
      }),
    ),
  ).rejects.toThrow(PayloadTooLargeError);
  const data = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(
    await readWorkspaceImage(
      new Request('http://localhost/image', { method: 'PUT', body: data }),
    ),
  ).toEqual(data);
});
