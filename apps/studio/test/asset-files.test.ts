import { describe, expect, it } from 'vite-plus/test';
import {
  assetUrl,
  fileProblem,
  formatBytes,
  maximumAssetBytes,
} from '../src/routes/_studio/projects/-utils/asset-files';

describe('asset files', () => {
  it('accepts the four image types up to 10 MB', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp', 'image/gif']) {
      expect(fileProblem({ type, size: maximumAssetBytes })).toBeNull();
    }

    expect(
      fileProblem({ type: 'image/png', size: maximumAssetBytes + 1 }),
    ).toBe('Choose a PNG, JPEG, WebP or GIF, up to 10 MB.');
    expect(fileProblem({ type: 'image/svg+xml', size: 10 })).not.toBeNull();
  });

  it('shows sizes in the largest whole unit', () => {
    expect(formatBytes(12)).toBe('12 bytes');
    expect(formatBytes(340 * 1024)).toBe('340 KB');
    expect(formatBytes(1.25 * 1024 * 1024)).toBe('1.3 MB');
  });

  it('loads images through the project’s asset route', () => {
    expect(assetUrl('p 1', 'a/2')).toBe('/api/projects/p%201/assets/a%2F2');
  });
});
