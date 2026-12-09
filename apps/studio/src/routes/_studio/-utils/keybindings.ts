export const studioKeys = {
  search: 'Mod+K',
  settings: 'Mod+,',
  sidebar: 'Mod+B',
  save: 'Mod+S',
  share: 'Mod+Shift+S',
  zoomIn: 'Mod+=',
  zoomOut: 'Mod+-',
  inspector: 'Mod+Alt+B',
} as const;

export const keybindings = [
  { label: 'Search and run commands', key: studioKeys.search, scope: 'Studio' },
  {
    label: 'Open current project or workspace settings',
    key: studioKeys.settings,
    scope: 'Studio',
  },
  {
    label: 'Toggle navigation sidebar',
    key: studioKeys.sidebar,
    scope: 'Studio',
  },
  { label: 'Share project', key: studioKeys.share, scope: 'Project' },
  { label: 'Save page', key: studioKeys.save, scope: 'Canvas' },
  { label: 'Zoom in', key: studioKeys.zoomIn, scope: 'Canvas' },
  { label: 'Zoom out', key: studioKeys.zoomOut, scope: 'Canvas' },
  {
    label: 'Toggle right inspector',
    key: studioKeys.inspector,
    scope: 'Canvas',
  },
  { label: 'Select', key: 'V', scope: 'Canvas' },
  { label: 'Draw rectangle', key: 'R', scope: 'Canvas' },
  { label: 'Draw circle', key: 'O', scope: 'Canvas' },
  { label: 'Draw text', key: 'T', scope: 'Canvas' },
  {
    label: 'Return to select tool / cancel drawing',
    key: 'Escape',
    scope: 'Canvas',
  },
  { label: 'Toggle preview', key: 'Mod+Enter', scope: 'Canvas' },
  { label: 'Duplicate selection', key: 'Mod+D', scope: 'Canvas' },
  { label: 'Group selection', key: 'Mod+G', scope: 'Canvas' },
  { label: 'Ungroup', key: 'Mod+Shift+G', scope: 'Canvas' },
  { label: 'Delete selection', key: 'Delete', scope: 'Canvas' },
  { label: 'Delete selection', key: 'Backspace', scope: 'Canvas' },
] as const;

export function hasOpenDialog() {
  return [
    ...document.querySelectorAll('[role="dialog"], [role="alertdialog"]'),
  ].some(
    (element) =>
      element.getAttribute('data-state') !== 'closed' &&
      element.getClientRects().length > 0,
  );
}
