import { createPageDocument, starterTheme } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  changeTypography,
  detachTokens,
  missingNodeTokens,
  tokenStatus,
} from '../src/routes/_studio/projects/-utils/tokens';

const theme = starterTheme();
const root = createPageDocument().nodes[0]!;

describe('inspector tokens', () => {
  it('detaches a text style into the element’s own fields before a change', () => {
    expect(
      changeTypography(
        { textStyle: { token: 'tok_text_heading1' }, textAlign: 'center' },
        theme,
        { fontSize: 40 },
      ),
    ).toEqual({
      textAlign: 'center',
      fontFamily: 'sans-serif',
      fontSize: 40,
      fontWeight: '700',
      lineHeight: 1.1,
      letterSpacing: -0.5,
    });
    expect(
      changeTypography({ fontSize: 12 }, theme, { lineHeight: 2 }),
    ).toEqual({ fontSize: 12, lineHeight: 2 });
  });

  it('lists and detaches only the tokens the theme lacks', () => {
    if (root.type !== 'rectangle') {
      throw new Error('The root is a rectangle.');
    }

    const node = {
      ...root,
      appearance: {
        fill: { token: 'tok_color_primary' },
        color: { token: 'tok_color_gone' },
        hover: {
          fill: { token: 'tok_color_gone' },
          color: { token: 'tok_color_primary' },
        },
      },
      layout: {
        ...root.layout,
        gap: { token: 'tok_space_gone' },
        padding: { ...root.layout.padding, top: { token: 'tok_space_md' } },
      },
    };
    const document = { ...createPageDocument(), nodes: [node] };

    expect(missingNodeTokens(document, node, theme).sort()).toEqual([
      'tok_color_gone',
      'tok_space_gone',
    ]);
    expect(
      detachTokens(node, missingNodeTokens(document, node, theme)),
    ).toMatchObject({
      appearance: { fill: { token: 'tok_color_primary' } },
      layout: { gap: 0, padding: { top: { token: 'tok_space_md' } } },
    });
    expect(
      detachTokens(node, missingNodeTokens(document, node, theme)).appearance,
    ).toEqual({
      fill: { token: 'tok_color_primary' },
      hover: { color: { token: 'tok_color_primary' } },
    });
  });

  it('detaches missing tokens from every size class and state', () => {
    const gone = { token: 'tok_color_gone' };
    const node = {
      ...root,
      overrides: { compact: { appearance: { fill: gone, opacity: 0.5 } } },
      stateOverrides: {
        loading: { appearance: { hover: { color: gone } }, hidden: true },
        error: { appearance: { hover: { color: gone }, opacity: 0.5 } },
        empty: { layout: { padding: { top: { token: 'tok_space_gone' } } } },
      },
    };
    const document = { ...createPageDocument(), nodes: [node] };
    const missing = missingNodeTokens(document, node, theme);
    const detached = detachTokens(node, missing);

    expect(missing.sort()).toEqual(['tok_color_gone', 'tok_space_gone']);
    expect(missingNodeTokens(document, detached, theme)).toEqual([]);
    expect(detached.overrides).toEqual({
      compact: { appearance: { opacity: 0.5 } },
    });
    expect(detached.stateOverrides?.loading).toMatchObject({ hidden: true });
    expect(detached.stateOverrides).not.toHaveProperty('empty');
    // An empty hover design would hide the one it falls back to.
    expect(detached.stateOverrides?.error).toEqual({
      appearance: { opacity: 0.5 },
    });
  });

  it('tells tokens gone from both themes from ones only the draft changes', () => {
    const node = {
      ...root,
      appearance: {
        fill: { token: 'tok_color_new' },
        color: { token: 'tok_color_primary' },
        borderColor: { token: 'tok_color_gone' },
      },
    };
    const document = { ...createPageDocument(), nodes: [node] };
    const draft = {
      ...theme,
      colors: [
        ...theme.colors.filter((token) => token.id !== 'tok_color_primary'),
        { id: 'tok_color_new', name: 'New', light: '#000000', dark: '#ffffff' },
      ],
    };

    expect(tokenStatus(document, node, theme, draft)).toEqual({
      gone: ['tok_color_gone'],
      unsaved: ['tok_color_new'],
      deleted: ['tok_color_primary'],
    });
    expect(tokenStatus(document, node, theme, theme).unsaved).toEqual([]);
  });
});
