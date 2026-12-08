import { PayloadTooLargeError } from '@texivora/kernel';

export const maximumImageBytes = 1024 * 1024;

export function imageContentType(
  bytes: Uint8Array,
  usage: 'upload' | 'favicon' = 'upload',
) {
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

  return usage === 'favicon' ? faviconContentType(bytes) : null;
}

// Sites also publish icon formats that uploads do not accept.
function faviconContentType(bytes: Uint8Array) {
  if (
    bytes.length >= 6 &&
    [0, 0, 1, 0].every((value, index) => bytes[index] === value)
  ) {
    return 'image/x-icon';
  }

  const start = new TextDecoder().decode(bytes.slice(0, 1024)).trimStart();

  if (/^GIF8[79]a/.test(start)) {
    return 'image/gif';
  }

  if (
    /^<(svg|\?xml|!--|!doctype svg)/i.test(start) &&
    /<svg[\s>]/i.test(start) &&
    !/<html/i.test(start)
  ) {
    return 'image/svg+xml';
  }

  return null;
}

export async function readLimited(
  body: ReadableStream<Uint8Array> | null,
  limit: number,
  { cancelOnTruncate = true }: { cancelOnTruncate?: boolean } = {},
) {
  const reader = body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let isTruncated = false;

  if (reader) {
    try {
      while (!isTruncated) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        isTruncated = size + value.byteLength > limit;
        const chunk = value.subarray(0, limit - size);
        size += chunk.byteLength;
        chunks.push(chunk);
      }

      if (isTruncated && cancelOnTruncate) {
        await reader.cancel();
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

  return { bytes, isTruncated };
}

export async function readImage(request: Request) {
  if (Number(request.headers.get('content-length')) > maximumImageBytes) {
    // Reject before reading without aborting the HTTP transport underneath
    // the response. Cancelling this stream can turn the intended 413 into a
    // connection reset in the local Worker proxy.
    throw new PayloadTooLargeError(undefined);
  }

  const { bytes, isTruncated } = await readLimited(
    request.body,
    maximumImageBytes,
    { cancelOnTruncate: false },
  );

  if (isTruncated) {
    throw new PayloadTooLargeError(undefined);
  }

  return bytes;
}
