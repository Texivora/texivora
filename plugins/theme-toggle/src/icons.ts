import type { IconDrawing } from '@texivora/kernel';

function drawing(shapes: string): IconDrawing {
  return {
    body: `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes}</g>`,
    width: 24,
    height: 24,
  };
}

/** What each icon that the plugin names draws. */
export const icons = {
  './light.svg': drawing(
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  ),
  './dark.svg': drawing(
    '<path d="M20.5 14A8.5 8.5 0 1 1 10 3.5 7 7 0 0 0 20.5 14z"/>',
  ),
  './system.svg': drawing(
    '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  ),
};
