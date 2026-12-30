import { wcagContrast } from 'culori';
import { describe, expect, it } from 'vite-plus/test';
import { createPageDocument } from './pages';
import {
  colorStyle,
  colorValue,
  drawnFonts,
  lowContrast,
  minimumContrast,
  missingTokens,
  type ProjectTheme,
  projectTheme,
  radiusValue,
  randomizeTheme,
  spacingValue,
  starterTheme,
  tokenUses,
  typography,
} from './theme';

/** A repeatable random source, so a failing seed can be replayed. */
function seeded(seed: number) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;

    return state / 4294967296;
  };
}

function contrastRules(theme: ProjectTheme) {
  const byRole = Object.fromEntries(
    theme.colors.flatMap((token) => (token.role ? [[token.role, token]] : [])),
  );

  return (['light', 'dark'] as const).flatMap((scheme) => {
    const value = (role: string) => byRole[role]![scheme];

    return [
      ['text', 'background'],
      ['text', 'surface'],
      ['mutedText', 'background'],
      ['mutedText', 'surface'],
      ['onPrimary', 'primary'],
    ].map(([foreground, background]) => ({
      rule: `${scheme} ${foreground} on ${background}`,
      contrast: wcagContrast(value(foreground!), value(background!)),
    }));
  });
}

describe('project theme', () => {
  it('starts every project with a valid starter theme', () => {
    const theme = starterTheme();

    expect(projectTheme.parse(theme)).toEqual(theme);
    expect(theme.colorScheme).toBe('light');

    for (const { rule, contrast } of contrastRules(theme)) {
      expect(contrast, rule).toBeGreaterThanOrEqual(minimumContrast);
    }
  });

  it('rejects repeated IDs, names and roles', () => {
    const theme = starterTheme();
    const [first, second] = theme.colors;

    expect(
      projectTheme.safeParse({
        ...theme,
        spacing: [...theme.spacing, { ...theme.spacing[0]!, id: first!.id }],
      }).success,
    ).toBe(false);
    expect(
      projectTheme.safeParse({
        ...theme,
        colors: [first, { ...second!, name: first!.name.toUpperCase() }],
      }).success,
    ).toBe(false);
    expect(
      projectTheme.safeParse({
        ...theme,
        colors: [first, { ...second!, role: first!.role }],
      }).success,
    ).toBe(false);
    expect(
      projectTheme.safeParse({
        ...theme,
        colors: [{ ...first!, light: 'red' }],
      }).success,
    ).toBe(false);
  });

  it('resolves token references and falls back when a token is missing', () => {
    const theme = starterTheme();
    const surface = { token: 'tok_color_surface' };
    const missing = { token: 'tok_gone' };

    expect(colorValue(surface, theme)).toBe('#f8fafc');
    expect(colorValue(surface, theme, 'dark')).toBe('#111827');
    expect(colorValue('#123456', theme)).toBe('#123456');
    expect(colorValue(missing, theme)).toBeUndefined();
    expect(colorStyle(surface)).toBe('var(--tx-color-tok_color_surface)');
    expect(colorStyle('#123456')).toBe('#123456');

    expect(spacingValue({ token: 'tok_space_md' }, theme)).toBe(16);
    expect(spacingValue(12, theme)).toBe(12);
    expect(spacingValue(missing, theme)).toBe(0);
    expect(spacingValue({ token: 'tok_space_md' }, undefined)).toBe(0);

    expect(radiusValue({ token: 'tok_radius_large' }, theme)).toBe(16);
    expect(radiusValue(missing, theme)).toBeUndefined();

    expect(
      typography({ textStyle: { token: 'tok_text_heading1' } }, theme),
    ).toEqual({
      fontFamily: 'sans-serif',
      fontSize: 48,
      fontWeight: '700',
      lineHeight: 1.1,
      letterSpacing: -0.5,
    });
    // Without the style, the element's own fields apply.
    expect(
      typography(
        { textStyle: missing, fontSize: 20, fontWeight: '500' },
        theme,
      ),
    ).toMatchObject({ fontSize: 20, fontWeight: '500' });
  });

  it('finds the tokens a page uses and the ones the theme lacks', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;

    if (root.type !== 'rectangle') {
      throw new Error('The page root is a rectangle.');
    }

    root.appearance = {
      fill: { token: 'tok_color_background' },
      textStyle: { token: 'tok_text_body' },
      hover: { fill: { token: 'tok_color_primary' } },
    };
    root.layout.gap = { token: 'tok_space_md' };
    root.layout.padding.left = { token: 'tok_gone' };
    root.stateOverrides = {
      loading: {
        appearance: {
          color: { token: 'tok_color_mutedText' },
          hover: { borderColor: { token: 'tok_color_border' } },
        },
        layout: { padding: { top: { token: 'tok_space_lg' } } },
      },
    };

    expect([...tokenUses(document)].sort()).toEqual([
      'tok_color_background',
      'tok_color_border',
      'tok_color_mutedText',
      'tok_color_primary',
      'tok_gone',
      'tok_space_lg',
      'tok_space_md',
      'tok_text_body',
    ]);
    expect(missingTokens(document, starterTheme())).toEqual(['tok_gone']);
  });

  it('leaves out a font that a text style took the place of', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    const theme = starterTheme();
    const body = theme.textStyles.find(({ id }) => id === 'tok_text_body')!;
    body.fontFamily = 'Lora, serif';

    root.appearance = { fontFamily: 'Mine' };
    root.overrides = {
      compact: { appearance: { textStyle: { token: 'tok_text_body' } } },
    };
    // The other sizes still have the element's own.
    expect(drawnFonts([document], theme, 'expanded')).toEqual([
      'Mine',
      'Lora, serif',
    ]);

    // A phone has the text style of a tablet, so not a font of its own.
    root.appearance = {};
    root.overrides = {
      medium: { appearance: { textStyle: { token: 'tok_text_body' } } },
      compact: { appearance: { fontFamily: 'Mine' } },
    };
    expect(drawnFonts([document], theme, 'expanded')).toEqual(['Lora, serif']);

    root.appearance = {
      fontFamily: 'Mine',
      textStyle: { token: 'tok_text_body' },
    };
    root.overrides = { compact: { appearance: { fontFamily: 'Also mine' } } };
    expect(drawnFonts([document], theme, 'expanded')).toEqual(['Lora, serif']);
  });

  it('counts a token of the wrong kind for its field as missing', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;

    if (root.type !== 'rectangle') {
      throw new Error('The page root is a rectangle.');
    }

    root.appearance = { fill: { token: 'tok_space_md' } };
    root.layout.gap = { token: 'tok_color_primary' };

    expect(missingTokens(document, starterTheme()).sort()).toEqual([
      'tok_color_primary',
      'tok_space_md',
    ]);
  });

  it('accepts only CSS hex color lengths in color tokens', () => {
    const theme = starterTheme();
    const color = theme.colors[0]!;
    const withDark = (dark: string) =>
      projectTheme.safeParse({
        ...theme,
        colors: [{ ...color, dark }],
      }).success;

    expect(withDark('#abcde')).toBe(false);
    expect(withDark('#abcdeff')).toBe(false);
    expect(withDark('#abcd')).toBe(true);
    expect(withDark('#aabbccdd')).toBe(true);
  });
});

describe('low contrast', () => {
  function withColor(role: string, values: { light?: string; dark?: string }) {
    const theme = starterTheme();

    return {
      ...theme,
      colors: theme.colors.map((token) =>
        token.role === role ? { ...token, ...values } : token,
      ),
    };
  }

  it('finds text that is hard to read, in each scheme by itself', () => {
    expect(lowContrast(starterTheme())).toEqual([]);
    expect(
      lowContrast(withColor('primary', { light: '#ffff00' })),
    ).toMatchObject([
      { scheme: 'light', text: 'On primary', behind: 'Primary' },
    ]);
    expect(
      lowContrast(withColor('mutedText', { dark: '#111827' })).map(
        ({ scheme, behind }) => `${scheme} ${behind}`,
      ),
    ).toEqual(['dark Background', 'dark Surface']);
  });

  it('says nothing about colors that something shows through', () => {
    for (const light of ['transparent', '#ffff0080']) {
      expect(lowContrast(withColor('primary', { light }))).toEqual([]);
    }
  });
});

describe('theme randomizer', () => {
  const families = ['Lora, serif', 'Georgia', 'sans-serif'];

  it('rerolls starter tokens, keeping their IDs and names, and leaves the rest', () => {
    const starter = starterTheme();
    const owned = {
      ...starter,
      colors: [
        ...starter.colors,
        { id: 'tok_brand', name: 'Brand', light: '#ff9e48', dark: '#ff9e48' },
      ],
    };
    const theme = randomizeTheme(owned, families, seeded(1));

    expect(projectTheme.parse(theme)).toEqual(theme);
    expect(theme.colors.map(({ id, name }) => ({ id, name }))).toEqual(
      owned.colors.map(({ id, name }) => ({ id, name })),
    );
    expect(theme.colors.at(-1)).toEqual(owned.colors.at(-1));
    expect(theme.spacing).toEqual(starter.spacing);
    expect(theme.radii.find((token) => token.name === 'Full')?.value).toBe(
      9999,
    );
    expect(theme).not.toEqual(owned);
  });

  it('keeps text legible in both schemes for any roll', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const theme = randomizeTheme(starterTheme(), families, seeded(seed));

      expect(projectTheme.safeParse(theme).success, `seed ${seed}`).toBe(true);

      for (const { rule, contrast } of contrastRules(theme)) {
        expect(contrast, `seed ${seed}: ${rule}`).toBeGreaterThanOrEqual(
          minimumContrast,
        );
      }
    }
  });

  it('rolls the same theme from the same random source', () => {
    expect(randomizeTheme(starterTheme(), families, seeded(7))).toEqual(
      randomizeTheme(starterTheme(), families, seeded(7)),
    );
  });
});
