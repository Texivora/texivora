const studioUrl =
  import.meta.env.VITE_STUDIO_URL ??
  (import.meta.env.DEV
    ? 'https://studio.texivora.localhost'
    : 'https://studio.texivora.com');

export function studioLink(path: `/${string}`) {
  return new URL(path, studioUrl).href;
}
