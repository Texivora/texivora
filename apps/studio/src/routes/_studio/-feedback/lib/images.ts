import type { FeedbackImage } from './types';

/** Longest side an attached image keeps; enough to read a screenshot, small enough for storage. */
const MAX_IMAGE_SIDE = 1280;
const IMAGE_QUALITY = 0.8;

export const MAX_IMAGES_PER_NOTE = 6;

/** Downscales an image file and re-encodes it as a JPEG data URL (transparency becomes white). */
export async function compressImage(file: File): Promise<FeedbackImage> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(
    1,
    MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height),
  );
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');

  canvas.width = width;
  canvas.height = height;

  if (!context) {
    bitmap.close();
    throw new Error('Canvas 2D is not available.');
  }

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  return {
    id: crypto.randomUUID(),
    src: canvas.toDataURL('image/jpeg', IMAGE_QUALITY),
    name: file.name || 'Pasted image',
    width,
    height,
  };
}

/** Image files from a paste, drop, or file input; anything else (text, other files) is ignored. */
export function getImageFiles(files: FileList | null | undefined) {
  return Array.from(files ?? []).filter((file) =>
    file.type.startsWith('image/'),
  );
}

export function isSameImages(
  a: FeedbackImage[] | undefined,
  b: FeedbackImage[] | undefined,
) {
  const left = a ?? [];
  const right = b ?? [];

  return (
    left.length === right.length &&
    left.every((image, index) => image.id === right[index]?.id)
  );
}
