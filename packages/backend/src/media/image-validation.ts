import { PayloadTooLargeError } from '@texivora/kernel';
import { Effect } from 'effect';
import { imageSize } from 'image-size';
import { StorageError } from '../errors';

export const maximumImageBytes = 1024 * 1024;
/** Images in a project's asset library are larger than icons. */
export const maximumAssetBytes = 10 * 1024 * 1024;

export function imageContentType(
  bytes: Uint8Array,
  usage: 'upload' | 'asset' | 'favicon' = 'upload',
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

  if (usage === 'asset') {
    return isGif(bytes) ? 'image/gif' : null;
  }

  return usage === 'favicon' ? faviconContentType(bytes) : null;
}

function isGif(bytes: Uint8Array) {
  return /^GIF8[79]a/.test(String.fromCharCode(...bytes.slice(0, 6)));
}

/**
 * The size an image shows at, read from its header, or null when the header
 * is unreadable. JPEG orientation turns the image as browsers do.
 */
export function imageDimensions(bytes: Uint8Array) {
  try {
    const { width, height, orientation } = imageSize(bytes);

    if (!width || !height) {
      return null;
    }

    return orientation && orientation >= 5
      ? { width: height, height: width }
      : { width, height };
  } catch {
    return null;
  }
}

/** What a library image is, or null for a file the library does not take. */
export function describeImage(bytes: Uint8Array) {
  const contentType = imageContentType(bytes, 'asset');
  const dimensions = contentType ? imageDimensions(bytes) : null;

  return contentType && dimensions ? { contentType, ...dimensions } : null;
}

/** The file name without its extension, trimmed to fit, or a default. */
export function assetName(fileName: string | null) {
  const name = (fileName ?? '')
    .replace(/\.[^.]*$/, '')
    .replace(/\p{Cc}/gu, '')
    .trim()
    .slice(0, 120);

  return name || 'Image';
}

/** The bytes that a request uploads, up to `limit`. */
export const readUploaded = Effect.fnUntraced(function* (
  request: Request,
  limit: number,
) {
  return yield* Effect.tryPromise({
    try: () => readImage(request, limit),
    catch: (cause) =>
      cause instanceof PayloadTooLargeError
        ? cause
        : new StorageError(undefined, { cause }),
  });
});

/** The bytes of an image that a request uploads to a library. */
export function readAsset(request: Request) {
  return readUploaded(request, maximumAssetBytes);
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

export async function readImage(request: Request, limit = maximumImageBytes) {
  if (Number(request.headers.get('content-length')) > limit) {
    // Reject before reading without aborting the HTTP transport underneath
    // the response. Cancelling this stream can turn the intended 413 into a
    // connection reset in the local Worker proxy.
    throw new PayloadTooLargeError(undefined);
  }

  const { bytes, isTruncated } = await readLimited(request.body, limit, {
    cancelOnTruncate: false,
  });

  if (isTruncated) {
    throw new PayloadTooLargeError(undefined);
  }

  return bytes;
}
