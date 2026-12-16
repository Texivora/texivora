import { describe, expect, it } from 'vite-plus/test';
import { copyReport } from '../src/routes/_studio/projects/-utils/copy-report';

describe('copy report', () => {
  it('says nothing when everything carried over', () => {
    expect(copyReport([])).toBe('');
  });

  it('sums up what each page could not keep', () => {
    expect(
      copyReport([
        {
          pageId: 'home',
          pageName: 'Home',
          notes: [
            { nodeId: 'a', kind: 'droppedLink' },
            { nodeId: 'b', kind: 'sizeDifference' },
            { nodeId: 'c', kind: 'sizeDifference' },
          ],
        },
        {
          pageId: 'about',
          pageName: 'About',
          notes: [
            { nodeId: 'd', kind: 'droppedLink' },
            { nodeId: 'e', kind: 'themeSize' },
          ],
        },
      ]),
    ).toBe(
      'Home: 1 link to a page outside the app was removed; 2 elements look slightly different on some sizes. About: 1 link to a page outside the app was removed; 1 element uses theme text styles or spacing that this app draws at another size on some screens.',
    );
  });
});
