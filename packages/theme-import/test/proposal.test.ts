import { type ProjectTheme, starterTheme } from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import { applyImport } from '../src/apply';
import { checkProposal, readProposal } from '../src/proposal';

const saved = starterTheme();

/** The saved theme with one color changed. */
function recolored(
  role: string,
  change: Partial<ProjectTheme['colors'][number]>,
): ProjectTheme {
  return {
    ...saved,
    colors: saved.colors.map((token) =>
      token.role === role ? { ...token, ...change } : token,
    ),
  };
}

/** What `theme` becomes when someone accepts a proposal as it opens. */
function accept(theme: ProjectTheme, proposed: ProjectTheme) {
  const { imported, matches } = readProposal(theme, { proposed, saved });

  return applyImport(theme, imported, {
    matches,
    addRest: true,
    useScheme: true,
    newId: (prefix) => `tok_${prefix}_new`,
  });
}

it('takes only what a proposal changes or adds', () => {
  const proposed = recolored('primary', { light: '#0f766e' });
  proposed.colors.push({
    id: 'tok_color_gold',
    name: 'Gold',
    light: '#d4a017',
    dark: '#d4a017',
  });
  proposed.radii = proposed.radii.map((token) =>
    token.name === 'Full' ? { ...token, value: 100 } : token,
  );
  const { imported } = readProposal(saved, { proposed, saved });

  expect(imported.colors.map(({ name }) => name)).toEqual(['Primary', 'Gold']);
  expect(imported.radii.map(({ name }) => name)).toEqual(['Full']);
  expect(imported.spacing).toEqual([]);
  expect(imported.textStyles).toEqual([]);
  expect(checkProposal(proposed, saved)).toEqual({
    changes: true,
    warnings: [],
  });
});

it('finds a token by what it is for when its ID differs', () => {
  const proposed = recolored('primary', { id: 'tok_mine' });

  expect(accept(saved, proposed)).toEqual(saved);
  expect(checkProposal(proposed, saved).changes).toBe(false);
});

it('keeps unsaved changes to whatever a proposal leaves alone', () => {
  const draft: ProjectTheme = {
    ...recolored('primary', { dark: '#5eead4', name: 'Brand' }),
    colorScheme: 'dark',
    textStyles: saved.textStyles.map((token) => ({ ...token, fontSize: 21 })),
  };
  const proposed = recolored('primary', { light: '#0f766e' });
  proposed.textStyles = saved.textStyles.map((token) =>
    token.role === 'body' ? { ...token, lineHeight: 2 } : token,
  );
  const accepted = accept(draft, proposed);

  expect(accepted.colorScheme).toBe('dark');
  expect(accepted.colors).toEqual(
    draft.colors.map((token) =>
      token.role === 'primary' ? { ...token, light: '#0f766e' } : token,
    ),
  );
  expect(accepted.textStyles).toEqual(
    draft.textStyles.map((token) =>
      token.role === 'body' ? { ...token, lineHeight: 2 } : token,
    ),
  );
});

it('adds a new token beside one with a name like it', () => {
  const small = { id: 'tok_space_mine', name: 'Small Gap', value: 6 };
  const before = { ...saved, spacing: [...saved.spacing, small] };
  const proposed = {
    ...before,
    spacing: [
      ...before.spacing,
      { id: 'tok_space_theirs', name: 'small-gap', value: 10 },
    ],
  };
  const { imported, matches } = readProposal(before, {
    proposed,
    saved: before,
  });

  expect(matches).toEqual({});
  expect(imported.spacing.map(({ name }) => name)).toEqual(['small-gap']);
});

it('sees that a proposal changes only the published colors', () => {
  expect(checkProposal({ ...saved, colorScheme: 'dark' }, saved)).toEqual({
    changes: true,
    warnings: [],
  });
});

it('warns about hard to read text and what accepting never does', () => {
  const proposed = recolored('mutedText', { name: 'Quiet', light: '#cccccc' });
  proposed.colors = proposed.colors.filter(({ role }) => role !== 'background');
  const { changes, warnings } = checkProposal(proposed, saved);

  expect(changes).toBe(true);
  expect(warnings).toEqual([
    // Compared with the background that stays.
    'Muted text on Background is hard to read in the light colors: its contrast is 1.61:1, and text needs 4.5:1.',
    expect.stringContaining('Muted text on Surface'),
    'Tokens are never removed, so these stay as they are: Background.',
    'Tokens are never renamed, so these keep their names: Muted text.',
  ]);
});
