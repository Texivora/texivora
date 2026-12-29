import {
  type ProjectTheme,
  projectTheme,
  starterTheme,
} from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import {
  acceptChanges,
  checkProposal,
  replacedBy,
  themeChanges,
} from '../src/proposal';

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

/** What `theme` becomes when someone accepts all of a proposal. */
function accept(theme: ProjectTheme, proposed: ProjectTheme) {
  return acceptChanges(theme, themeChanges({ proposed, saved }));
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
  const changes = themeChanges({ proposed, saved });

  expect(changes.map(({ kind, name }) => `${kind}/${name}`)).toEqual([
    'colors/Primary',
    'colors/Gold',
    'radii/Full',
  ]);
  expect(accept(saved, proposed)).toEqual(proposed);
  expect(checkProposal(proposed, saved)).toEqual({
    changes: true,
    warnings: [],
  });
});

it('makes a theme that can be saved, also from tokens without a role', () => {
  const proposed = {
    ...saved,
    spacing: saved.spacing.map((token) => ({
      ...token,
      value: token.value + 1,
    })),
  };

  expect(projectTheme.parse(accept(saved, proposed))).toEqual(proposed);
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

it('says what a change replaces in a theme with unsaved edits', () => {
  const [change] = themeChanges({
    proposed: recolored('primary', { light: '#0f766e' }),
    saved,
  });
  const draft = recolored('primary', { light: '#cc22aa' });

  expect(change && replacedBy(draft, change)).toMatchObject({
    light: '#cc22aa',
  });
});

it('takes one change and leaves the others', () => {
  const proposed = recolored('primary', { light: '#0f766e' });
  proposed.colorScheme = 'dark';
  const [primary] = themeChanges({ proposed, saved });

  expect(primary && acceptChanges(saved, [primary])).toEqual(
    recolored('primary', { light: '#0f766e' }),
  );
});

it('adds a new token once, under a name of its own', () => {
  const gold = {
    id: 'tok_color_gold',
    name: 'Gold',
    light: '#d4a017',
    dark: '#d4a017',
  };
  const proposed = { ...saved, colors: [...saved.colors, gold] };
  const draft = {
    ...saved,
    colors: [...saved.colors, { ...gold, id: 'tok_color_mine' }],
  };
  const accepted = accept(draft, proposed);

  expect(accepted.colors.slice(-2).map(({ name }) => name)).toEqual([
    'Gold',
    'Gold 2',
  ]);
  expect(accept(accepted, proposed)).toEqual(accepted);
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
