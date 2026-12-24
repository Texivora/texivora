import {
  lowContrast,
  minimumContrast,
  type ProjectTheme,
} from '@texivora/kernel';
import { applyImport } from './apply';
import { suggestMatches } from './match';
import { readTheme } from './read-theme';
import type { ImportedTheme } from './types';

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

/** The tokens whose values differ from the saved one's, and new tokens. */
function changed<Item extends Token>(
  tokens: readonly Item[],
  saved: readonly Item[],
) {
  return tokens.filter((token) => {
    const before = counterpart(saved, token);
    const { id, name, role } = before ?? token;

    return (
      !before ||
      Object.entries({ ...token, id, name, role }).some(
        ([field, value]) => before[field as keyof Item] !== value,
      )
    );
  });
}

/**
 * A theme someone proposes, as an import with only what it changes. Values it
 * leaves alone would otherwise replace what the person changed since.
 */
export function readProposal(
  proposed: ProjectTheme,
  saved: ProjectTheme,
): ImportedTheme {
  return readTheme({
    ...proposed,
    colors: changed(proposed.colors, saved.colors),
    spacing: changed(proposed.spacing, saved.spacing),
    radii: changed(proposed.radii, saved.radii),
    textStyles: changed(proposed.textStyles, saved.textStyles),
  });
}

function names(tokens: readonly Token[]) {
  return tokens.map((token) => token.name).join(', ');
}

/**
 * Whether accepting a proposal would change the saved theme, and what whoever
 * proposes it should know first.
 */
export function checkProposal(proposed: ProjectTheme, saved: ProjectTheme) {
  const imported = readProposal(proposed, saved);
  let added = 0;
  const accepted = applyImport(saved, imported, {
    matches: suggestMatches(saved, imported),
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
