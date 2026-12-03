import appleTouchIcon from '../assets/apple-touch-icon.png?no-inline';
import png from '../assets/favicon.png?no-inline';
import svg from '../assets/favicon.svg?no-inline';

/** Head links for a root route. */
export const faviconLinks = [
  { rel: 'icon', href: png, type: 'image/png', sizes: '96x96' },
  { rel: 'icon', href: svg, type: 'image/svg+xml', sizes: 'any' },
  { rel: 'apple-touch-icon', href: appleTouchIcon, sizes: '180x180' },
];
