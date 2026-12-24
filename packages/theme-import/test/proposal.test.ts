import { type ProjectTheme, starterTheme } from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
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
  const imported = readProposal(proposed, saved);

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

  expect(readProposal(proposed, saved).colors).toEqual([]);
  expect(checkProposal(proposed, saved).changes).toBe(false);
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
