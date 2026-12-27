import {
  lowContrast,
  minimumContrast,
  type ProjectTheme,
} from '@texivora/kernel';
import { applyImport } from './apply';
import { readTheme } from './read-theme';
import type { ImportedTheme, ThemeMatches } from './types';

type Token = { id: string; name: string; role?: string | undefined };

const kinds = ['colors', 'spacing', 'radii', 'textStyles'] as const;

/** The token of `tokens` that `token` stands for: the one with its role or ID. */
function counterpart<Item extends Token>(
  tokens: readonly Item[],
  token: Token,
) {
  return (
    tokens.find(
      (item) => item.role !== undefined && item.role === token.role,
    ) ?? tokens.find((item) => item.id === token.id)
  );
}

/**
 * What a proposal does to the tokens of one kind: the ones it changes, as they
 * would be in `current`, and new ones. The first are noted in `matches`.
 */
function readTokens<Item extends Token>(
  current: readonly Item[],
  proposed: readonly Item[],
  saved: readonly Item[],
  matches: ThemeMatches,
) {
  return proposed.flatMap((token) => {
    const before = counterpart(saved, token);

    if (!before) {
      return [token];
    }

    const { id, name, role } = before;
    const changes = Object.fromEntries(
      Object.entries({ ...token, id, name, role }).filter(
        ([field, value]) => before[field as keyof Item] !== value,
      ),
    );

    if (Object.keys(changes).length === 0) {
      return [];
    }

    const target = counterpart(current, before);

    // It was deleted since, so taking it would add it again.
    if (!target) {
      return [token];
    }

    matches[target.id] = token.id;

    return [{ ...target, ...changes, id: token.id }];
  });
}

/** A theme someone proposes, and the saved one it started from. */
export type ThemeProposal = { proposed: ProjectTheme; saved: ProjectTheme };

/**
 * A proposal as an import into `theme`, which may have unsaved changes. Only
 * the fields it changes differ from `theme`, so accepting it keeps the rest.
 * Its tokens are matched by role and ID: a new one with a name like another's
 * is still a new one.
 */
export function readProposal(
  theme: ProjectTheme,
  { proposed, saved }: ThemeProposal,
) {
  const matches: ThemeMatches = {};
  const imported: ImportedTheme = {
    ...readTheme({
      ...proposed,
      colors: readTokens(theme.colors, proposed.colors, saved.colors, matches),
      spacing: readTokens(
        theme.spacing,
        proposed.spacing,
        saved.spacing,
        matches,
      ),
      radii: readTokens(theme.radii, proposed.radii, saved.radii, matches),
      textStyles: readTokens(
        theme.textStyles,
        proposed.textStyles,
        saved.textStyles,
        matches,
      ),
    }),
    colorScheme:
      proposed.colorScheme === saved.colorScheme
        ? undefined
        : proposed.colorScheme,
  };

  return { imported, matches };
}

type Change<Kind, Value> = {
  kind: Kind;
  /** The token’s ID, in the theme it changes or else in the proposed one. */
  id: string;
  name: string;
  /** Undefined for a new token. */
  before: Value | undefined;
  after: Value;
};
export type ThemeChange =
  | Change<'colorScheme', ProjectTheme['colorScheme']>
  | {
      [Kind in (typeof kinds)[number]]: Change<
        Kind,
        ProjectTheme[Kind][number]
      >;
    }[(typeof kinds)[number]];

/** What a proposal changes about the theme it started from, one by one. */
export function themeChanges({ proposed, saved }: ThemeProposal) {
  const tokens = kinds.flatMap((kind) =>
    (proposed[kind] as Token[]).flatMap((token) => {
      const before = counterpart<Token>(saved[kind], token);
      // Its ID, name and role stay as they are.
      const after = before
        ? { ...token, id: before.id, name: before.name, role: before.role }
        : token;
      const same =
        before &&
        Object.entries(after).every(
          ([field, value]) => before[field as keyof Token] === value,
        );

      return same
        ? []
        : [{ kind, id: after.id, name: after.name, before, after }];
    }),
  ) as ThemeChange[];

  return proposed.colorScheme === saved.colorScheme
    ? tokens
    : [
        ...tokens,
        {
          kind: 'colorScheme',
          id: 'colorScheme',
          name: 'Published colors',
          before: saved.colorScheme,
          after: proposed.colorScheme,
        } satisfies ThemeChange,
      ];
}

function names(tokens: readonly Token[]) {
  return tokens.map((token) => token.name).join(', ');
}

/**
 * Whether accepting a proposal would change the saved theme, and what whoever
 * proposes it should know first.
 */
export function checkProposal(proposed: ProjectTheme, saved: ProjectTheme) {
  const { imported, matches } = readProposal(saved, { proposed, saved });
  let added = 0;
  const accepted = applyImport(saved, imported, {
    matches,
    addRest: true,
    useScheme: true,
    newId: (prefix) => {
      added += 1;

      return `tok_${prefix}_${added}`;
    },
  });
  const tokens = kinds.flatMap((kind) =>
    saved[kind].map((token: Token) => ({
      token,
      proposed: counterpart<Token>(proposed[kind], token),
    })),
  );
  const leftOut = tokens.filter((item) => !item.proposed);
  const renamed = tokens.filter(
    (item) => item.proposed && item.proposed.name !== item.token.name,
  );
  const warnings = lowContrast(accepted).map(
    ({ scheme, text, behind, contrast }) =>
      `${text} on ${behind} is hard to read in the ${scheme} colors: its contrast is ${contrast.toFixed(2)}:1, and text needs ${minimumContrast}:1.`,
  );

  if (leftOut.length > 0) {
    warnings.push(
      `Tokens are never removed, so these stay as they are: ${names(leftOut.map((item) => item.token))}.`,
    );
  }

  if (renamed.length > 0) {
    warnings.push(
      `Tokens are never renamed, so these keep their names: ${names(renamed.map((item) => item.token))}.`,
    );
  }

  return {
    changes: JSON.stringify(accepted) !== JSON.stringify(saved),
    warnings,
  };
}
