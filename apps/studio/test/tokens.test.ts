import { createPageDocument, starterTheme } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  changeTypography,
  detachMissingTokens,
  missingNodeTokens,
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
    expect(detachMissingTokens(node, theme)).toMatchObject({
      appearance: { fill: { token: 'tok_color_primary' } },
      layout: { gap: 0, padding: { top: { token: 'tok_space_md' } } },
    });
    expect(detachMissingTokens(node, theme).appearance).not.toHaveProperty(
      'color',
    );
  });
});
