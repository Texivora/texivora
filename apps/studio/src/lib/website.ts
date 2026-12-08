export const websiteUrl =
  import.meta.env.VITE_WEBSITE_URL ??
  (import.meta.env.DEV ? 'http://localhost:3001' : 'https://texivora.com');
