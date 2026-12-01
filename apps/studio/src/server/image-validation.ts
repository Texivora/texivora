import { PayloadTooLargeError } from '@texivora/kernel';

export const maximumWorkspaceImageBytes = 1024 * 1024;

export function workspaceImageContentType(bytes: Uint8Array) {
  if (
    bytes.length >= 8 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every(
      (value, index) => bytes[index] === value,
    )
  ) {
    return 'image/png';
  }

  if (
    bytes.length >= 3 &&
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[2] === 255
  ) {
    return 'image/jpeg';
  }

  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export async function readWorkspaceImage(request: Request) {
  if (
    Number(request.headers.get('content-length')) > maximumWorkspaceImageBytes
  ) {
    await request.body?.cancel();
    throw new PayloadTooLargeError(undefined);
  }

  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  if (reader) {
    try {
      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        size += value.byteLength;

        if (size > maximumWorkspaceImageBytes) {
          await reader.cancel();
          throw new PayloadTooLargeError(undefined);
        }

        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
  }

  const bytes = new Uint8Array(size);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }

  return bytes;
}
