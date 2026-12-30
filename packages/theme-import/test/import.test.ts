import {
  type ProjectTheme,
  projectTheme,
  starterTheme,
} from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import { readThemeFile } from '../src/file';
import {
  applyImport,
  exportTheme,
  suggestMatches,
  withFonts,
} from '../src/index';

let ids = 0;

/** Imports a file into a theme with the suggested matches. */
function importInto(theme: ProjectTheme, file: string, addRest = true) {
  const imported = readThemeFile(file);
  const next = applyImport(theme, imported, {
    matches: suggestMatches(theme, imported),
    addRest,
    useScheme: true,
    newId: (prefix) => `tok_${prefix}_new${ids++}`,
  });

  // Whatever a file holds, the result can be saved.
  expect(projectTheme.safeParse(next).error).toBeUndefined();

  return { imported, theme: next };
}

function color(theme: ProjectTheme, role: string) {
  const token = theme.colors.find((item) => item.role === role);

  return token && [token.light, token.dark];
}

function named(theme: ProjectTheme, kind: 'colors' | 'radii', name: string) {
  return theme[kind].find((token) => token.name === name);
}

describe('stylesheets', () => {
  it('reads a Tailwind theme with a dark version into the right roles', () => {
    const { theme, imported } = importInto(
      starterTheme(),
      `
      @import "tailwindcss";
      @custom-variant dark (&:is(.dark *));
      :root {
        --radius: 0.625rem;
        --background: oklch(1 0 0);
        --foreground: #111111;
        --card: #fafafa;
        --card-foreground: #111111;
        --primary: rgb(200 30 30);
        --primary-foreground: white;
        --muted-foreground: #666;
        --border: #dddddd;
        --chart-1: #00ff00;
        --shadow-sm: 0 1px 2px 0 rgb(0 0 0 / 0.05);
      }
      .dark {
        --background: #101010;
        --foreground: #f0f0f0;
        --card: #202020;
        --primary: #ff8080;
        --primary-foreground: #000;
        --muted-foreground: #999;
        --border: rgb(255 255 255 / 50%);
      }
      @theme inline {
        --color-background: var(--background);
        --color-primary: var(--primary);
        --font-sans: "Inter", ui-sans-serif, system-ui;
        --font-heading: Playfair Display, serif;
        --radius-sm: calc(var(--radius) - 4px);
        --radius-md: calc(var(--radius) - 2px);
        --radius-lg: var(--radius);
        --text-5xl: 3rem;
        --text-5xl--line-height: 3.6rem;
        --text-5xl--letter-spacing: -0.02em;
        --text-5xl--font-weight: 800;
      }
      .card { --background: #ff00ff; color: red }
      @media (min-width: 40rem) { :root { --primary: #0000ff } }
      `,
    );

    expect(color(theme, 'background')).toEqual(['#ffffff', '#101010']);
    expect(color(theme, 'surface')).toEqual(['#fafafa', '#202020']);
    expect(color(theme, 'text')).toEqual(['#111111', '#f0f0f0']);
    expect(color(theme, 'primary')).toEqual(['#c81e1e', '#ff8080']);
    expect(color(theme, 'onPrimary')).toEqual(['#ffffff', '#000000']);
    expect(color(theme, 'mutedText')).toEqual(['#666666', '#999999']);
    expect(color(theme, 'border')).toEqual(['#dddddd', '#ffffff80']);
    expect(
      ['small', 'medium', 'large'].map(
        (role) => theme.radii.find((token) => token.role === role)?.value,
      ),
    ).toEqual([6, 8, 10]);
    // What no role takes becomes a new token, with one value for both.
    expect(named(theme, 'colors', 'Chart 1')).toMatchObject({
      light: '#00ff00',
      dark: '#00ff00',
    });
    // Aliases of the same color are not new colors.
    expect(
      theme.colors.filter((token) => /^Primary/.test(token.name)),
    ).toHaveLength(1);
    expect(
      theme.textStyles.find((token) => token.role === 'heading1')?.fontFamily,
    ).toBe('serif');
    expect(
      theme.textStyles.find((token) => token.role === 'body')?.fontFamily,
    ).toBe('sans-serif');
    expect(theme.textStyles.at(-1)).toMatchObject({
      name: '5xl',
      fontSize: 48,
      lineHeight: 1.2,
      letterSpacing: -0.96,
      fontWeight: '800',
    });
    expect(imported.leftOut).toEqual(['shadow-sm']);
  });

  it('reads color channels and a dark version that follows the device', () => {
    const { theme } = importInto(
      starterTheme(),
      `@layer base {
        :root { --background: 0 0% 100%; --primary: 240 100% 50%; --weight: 400 }
        @media (prefers-color-scheme: dark) {
          :root:not([data-theme="light"]) { --background: 0 0% 0%; }
        }
      }`,
    );

    expect(color(theme, 'background')).toEqual(['#ffffff', '#000000']);
    expect(color(theme, 'primary')).toEqual(['#0000ff', '#0000ff']);
  });

  it('keeps the theme’s dark colors and other tokens without a dark version', () => {
    const start = starterTheme();
    const { theme } = importInto(
      start,
      ':root { --brand: #123456; --accent-2: #654321; --loop: var(--loop) }',
      false,
    );

    expect(color(theme, 'primary')).toEqual(['#123456', '#818cf8']);
    expect(color(theme, 'background')).toEqual(color(start, 'background'));
    expect(theme.colors).toHaveLength(start.colors.length);
  });

  it('stops at values built to grow forever', () => {
    const steps = Array.from(
      { length: 60 },
      (_, index) =>
        `--v${index}: var(--v${index + 1}, var(--v${index + 1}, var(--w${index + 1})));--w${index}: var(--w${index + 1}) var(--w${index + 1});`,
    ).join('');

    expect(
      readThemeFile(`:root { ${steps} --w60: red; --primary: red }`).colors.map(
        (item) => item.key,
      ),
    ).toContain('primary');
  });
});

describe('design tokens', () => {
  it('reads types from groups, references, and light and dark groups', () => {
    const { theme } = importInto(
      starterTheme(),
      JSON.stringify({
        palette: {
          $type: 'color',
          red: {
            $value: {
              colorSpace: 'srgb',
              components: [1, 0, 0],
              hex: '#ff0000',
            },
          },
          pink: { $value: '#ff8080' },
          night: { $root: { $value: '#000022' } },
        },
        light: {
          color: {
            $type: 'color',
            primary: { $value: '{palette.red}' },
            background: { $ref: '#/palette/pink' },
            border: {
              $value: {
                colorSpace: 'srgb',
                components: [
                  0,
                  { $ref: '#/palette/red/$value/components/0' },
                  0,
                ],
              },
            },
          },
        },
        dark: {
          color: {
            $type: 'color',
            primary: { $value: '{palette.pink}' },
            background: { $value: '{palette.night.$root}' },
          },
        },
        radius: {
          $type: 'dimension',
          sm: { $value: { value: 0.125, unit: 'rem' } },
          pill: { $value: '40px' },
        },
        spacing: { md: { $type: 'dimension', $value: '20px' } },
        type: {
          h1: {
            $type: 'typography',
            $value: {
              fontFamily: ['Georgia', 'serif'],
              fontSize: { value: 60, unit: 'px' },
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: { value: -1, unit: 'px' },
            },
          },
        },
      }),
    );

    expect(color(theme, 'primary')).toEqual(['#ff0000', '#ff8080']);
    expect(color(theme, 'background')).toEqual(['#ff8080', '#000022']);
    expect(color(theme, 'border')).toEqual(['#00ff00', '#00ff00']);
    expect(theme.radii.find((token) => token.role === 'small')?.value).toBe(2);
    expect(named(theme, 'radii', 'Pill')).toMatchObject({ value: 40 });
    expect(theme.spacing.find((token) => token.name === 'MD')?.value).toBe(20);
    expect(
      theme.textStyles.find((token) => token.role === 'heading1'),
    ).toMatchObject({
      fontFamily: 'Georgia',
      fontSize: 60,
      fontWeight: '800',
      lineHeight: 1.05,
      letterSpacing: -1,
    });
  });
});

describe('exported themes', () => {
  it('come back the same in another project, renamed tokens included', () => {
    const start = starterTheme();
    const source: ProjectTheme = {
      ...start,
      colorScheme: 'dark',
      colors: [
        ...start.colors.map((token) =>
          token.role === 'primary'
            ? { ...token, name: 'Brand', light: '#010203', dark: '#040506' }
            : token,
        ),
        {
          id: 'tok_color_extra',
          name: 'Extra',
          light: '#111111',
          dark: '#222222',
        },
      ],
    };
    const { theme } = importInto(start, exportTheme(source));

    expect(color(theme, 'primary')).toEqual(['#010203', '#040506']);
    expect(theme.colors).toHaveLength(source.colors.length);
    expect(theme.colors.at(-1)).toMatchObject({
      name: 'Extra',
      light: '#111111',
      dark: '#222222',
    });
    expect({ ...theme, colors: [] }).toEqual({ ...source, colors: [] });

    // Importing it again after a change updates the token it added.
    const again = importInto(
      theme,
      exportTheme({
        ...source,
        colors: source.colors.map((token) =>
          token.name === 'Extra' ? { ...token, light: '#333333' } : token,
        ),
      }),
    );

    expect(again.theme.colors).toHaveLength(source.colors.length);
    expect(again.theme.colors.at(-1)).toEqual({
      ...theme.colors.at(-1),
      light: '#333333',
    });
  });
});

it('says what is wrong with a file it cannot use', () => {
  expect(() => readThemeFile('{ "a": ')).toThrow('not valid JSON');
  expect(() => readThemeFile('p { color: red }')).toThrow('No colors');
  expect(() => readThemeFile('{"format":"texivora-theme"}')).toThrow(
    'changed after it was exported',
  );
});

it('uses the fonts of the project, also in text styles', () => {
  const file = JSON.stringify({
    title: {
      $type: 'typography',
      $value: { fontFamily: ['Lora', 'serif'], fontSize: '32px' },
    },
  });
  const theme = readThemeFile(file);

  expect(theme.textStyles).toMatchObject([
    { fontFamily: 'serif', originalFont: 'Lora' },
  ]);
  expect(withFonts(theme, ['Lora, serif']).textStyles).toMatchObject([
    { fontFamily: 'Lora, serif', isFontMissing: false },
  ]);

  // A theme from another project keeps the font, and says when it is not here.
  const own = {
    ...theme,
    textStyles: [{ key: 'one', name: 'Body', fontFamily: 'Lora, serif' }],
  };
  expect(withFonts(own, ['serif']).textStyles).toMatchObject([
    { fontFamily: 'Lora, serif', isFontMissing: true },
  ]);
  // Files are found by the whole value, so the project's own one is used.
  expect(withFonts(own, ['Lora, sans-serif']).textStyles).toMatchObject([
    { fontFamily: 'Lora, sans-serif', isFontMissing: false },
  ]);
});
