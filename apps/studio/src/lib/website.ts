export const websiteUrl =
  import.meta.env.VITE_WEBSITE_URL ??
  (import.meta.env.DEV ? 'https://texivora.localhost' : 'https://texivora.com');
