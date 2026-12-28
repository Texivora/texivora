import { type ProjectTheme, starterTheme } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  type CanvasTheme,
  sizeClassTheme,
} from '../src/routes/_studio/projects/-utils/canvas-theme';

const project = starterTheme();
const canvas: CanvasTheme = {
  theme: project,
  projectTheme: project,
  saved: project,
  scheme: 'light',
  chosenScheme: 'light',
  size: 'compact',
};

function heading1(theme: ProjectTheme | undefined) {
  return theme?.textStyles.find((style) => style.role === 'heading1')?.fontSize;
}

describe('size class canvas theme', () => {
  it('shrinks text styles for an adapting page on phones', () => {
    expect(heading1(sizeClassTheme(canvas, 'compact', true).theme)).toBe(34);
    expect(heading1(sizeClassTheme(canvas, 'compact', false).theme)).toBe(48);
  });

  // Overview draws companion boards inside the open page's editor.
  it('adapts a page inside another page once, by its own setting', () => {
    const open = sizeClassTheme(canvas, 'compact', true);

    expect(heading1(sizeClassTheme(open, 'compact', true).theme)).toBe(34);
    expect(heading1(sizeClassTheme(open, 'compact', false).theme)).toBe(48);
  });
});
