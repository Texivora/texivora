import appleTouchIcon from '../assets/apple-touch-icon.png?no-inline';
import png from '../assets/favicon.png?no-inline';
import inlineSvg from '../assets/favicon.svg?inline';
import svg from '../assets/favicon.svg?no-inline';
import { labelIcon } from './label-icon';

/** Head links for a root route. A dev server's icon says it is local. */
export const faviconLinks = import.meta.env.DEV
  ? [
      {
        rel: 'icon',
        href: labelIcon(inlineSvg, 'LOCAL'),
        type: 'image/svg+xml',
        sizes: 'any',
      },
    ]
  : [
      { rel: 'icon', href: png, type: 'image/png', sizes: '96x96' },
      { rel: 'icon', href: svg, type: 'image/svg+xml', sizes: 'any' },
      { rel: 'apple-touch-icon', href: appleTouchIcon, sizes: '180x180' },
    ];
