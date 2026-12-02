const studioUrl = import.meta.env.DEV
  ? 'http://localhost:3000'
  : 'https://studio.texivora.com';

export function studioLink(path: `/${string}`) {
  return new URL(path, studioUrl).href;
}
