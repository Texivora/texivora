import { describeImage } from './image-validation';

function isText(bytes: Uint8Array) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);

    return !/[^\P{Cc}\t\n\r\f]/u.test(text);
  } catch {
    return false;
  }
}

export function allowsToolFile(
  types: readonly string[],
  bytes: Uint8Array,
  name: string | null,
) {
  const filename = name?.trim().toLowerCase() ?? '';
  const hasName = filename.length <= 255 && !/[/\\\p{Cc}]/u.test(filename);

  if (
    hasName &&
    types.some(
      (type) =>
        type.startsWith('.') &&
        filename.length > type.length &&
        filename.endsWith(type),
    )
  ) {
    return true;
  }

  const header = String.fromCharCode(...bytes.subarray(0, 8));

  if (/^%PDF-\d\.\d/.test(header)) {
    return types.includes('application/pdf');
  }

  if (describeImage(bytes)) {
    return types.includes('image/*');
  }

  return types.includes('text/*') && isText(bytes);
}
