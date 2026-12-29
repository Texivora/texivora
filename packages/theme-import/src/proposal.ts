import {
  lowContrast,
  minimumContrast,
  type ProjectTheme,
  uniqueTokenName,
} from '@texivora/kernel';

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
 * A token with its values from `token`, and the ID, name and role of `kept`.
 * One without a role has no field for it, as spacing can't have one.
 */
function withValues<Item extends Token>(token: Item, kept: Token) {
  const { role: _role, ...values } = token;
  const { id, name, role } = kept;

  return { ...values, id, name, ...(role && { role }) };
}

/** A theme someone proposes, and the saved one it started from. */
export type ThemeProposal = { proposed: ProjectTheme; saved: ProjectTheme };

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

/** Spacing and radii share names such as “Medium”, so these say what it is. */
export function changeName({ kind, name }: ThemeChange) {
  switch (kind) {
    case 'spacing':
      return `${name} spacing`;
    case 'radii':
      return `${name} radius`;
    default:
      return name;
  }
}

/** What a proposal changes about the theme it started from, one by one. */
export function themeChanges({ proposed, saved }: ThemeProposal) {
  const tokens = kinds.flatMap((kind) =>
    (proposed[kind] as Token[]).flatMap((token) => {
      const before = counterpart<Token>(saved[kind], token);
      // Its ID, name and role stay as they are.
      const after = before ? withValues(token, before) : token;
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

/**
 * What a change would replace in a theme, which may have edits the proposal
 * knows nothing about. Undefined when it would add a token.
 */
export function replacedBy(
  theme: ProjectTheme,
  change: ThemeChange,
): ThemeChange['before'] {
  if (change.kind === 'colorScheme') {
    return theme.colorScheme;
  }

  return counterpart<ProjectTheme[typeof change.kind][number]>(
    theme[change.kind],
    change.before ?? change.after,
  );
}

function acceptChange(theme: ProjectTheme, change: ThemeChange): ProjectTheme {
  if (change.kind === 'colorScheme') {
    return { ...theme, colorScheme: change.after };
  }

  const { kind, after } = change;
  const before: Token | undefined = change.before;
  const tokens: Token[] = theme[kind];
  const target = counterpart<Token>(tokens, before ?? after);

  // It is new, or was deleted since.
  if (!target) {
    const name = uniqueTokenName(after.name, tokens);

    return { ...theme, [kind]: [...tokens, { ...after, name }] };
  }

  const changed = Object.fromEntries(
    Object.entries(after).filter(
      ([field, value]) => before?.[field as keyof Token] !== value,
    ),
  );

  return {
    ...theme,
    [kind]: tokens.map((token) =>
      token === target ? withValues({ ...token, ...changed }, target) : token,
    ),
  };
}

/**
 * A theme with some of the changes of a proposal. It may have unsaved edits:
 * each change sets only the fields it is about, so the rest stays. Tokens keep
 * their names and roles, and a new one keeps the ID it was proposed with.
 */
export function acceptChanges(
  theme: ProjectTheme,
  changes: readonly ThemeChange[],
) {
  return changes.reduce(acceptChange, theme);
}

function names(tokens: readonly Token[]) {
  return tokens.map((token) => token.name).join(', ');
}

/**
 * Whether accepting a proposal would change the saved theme, and what whoever
 * proposes it should know first.
 */
export function checkProposal(proposed: ProjectTheme, saved: ProjectTheme) {
  const changes = themeChanges({ proposed, saved });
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
  const warnings = lowContrast(acceptChanges(saved, changes)).map(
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
    changes: changes.length > 0,
    warnings,
  };
}
