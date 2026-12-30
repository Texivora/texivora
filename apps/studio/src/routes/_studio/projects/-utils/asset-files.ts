import { z } from 'zod';

/** What the asset library accepts; the server checks the bytes again. */
export const assetTypes = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
];
export const maximumAssetBytes = 10 * 1024 * 1024;
export const assetRule = 'PNG, JPEG, WebP or GIF, up to 10 MB';

/** Where Studio loads an asset's image from. */
export function assetUrl(projectId: string, assetId: string) {
  return `/api/projects/${encodeURIComponent(projectId)}/assets/${encodeURIComponent(assetId)}`;
}

/** Where Studio loads a file of a font from. */
export function fontUrl(projectId: string, file: string) {
  return `/api/projects/${encodeURIComponent(projectId)}/fonts/${encodeURIComponent(file)}`;
}

/**
 * Where a file that a site would publish is now: an image of the library, which
 * the file is named after, or a font of the project.
 */
export function projectFileUrl(projectId: string, file: string) {
  return file.endsWith('.woff2')
    ? fontUrl(projectId, file)
    : assetUrl(projectId, file.replace(/\.[a-z]+$/, ''));
}

/** Why a file cannot be uploaded, or null when it can be tried. */
export function fileProblem(file: { type: string; size: number }) {
  if (!assetTypes.includes(file.type) || file.size > maximumAssetBytes) {
    return `Choose a ${assetRule}.`;
  }

  return null;
}

/** 1.2 MB, 340 KB or 12 bytes. */
export function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }

  return `${bytes} bytes`;
}

/** The drag data an image from the picker carries onto the canvas. */
export const assetDragType = 'application/x-texivora-asset';

const draggedAsset = z.object({
  assetId: z.string(),
  name: z.string(),
  width: z.number().positive(),
  height: z.number().positive(),
});

export type DraggedAsset = z.infer<typeof draggedAsset>;

/** The library image a drag carries, if it carries one. */
export function readDraggedAsset(data: string) {
  try {
    const parsed = draggedAsset.safeParse(JSON.parse(data));

    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
