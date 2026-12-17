import {
  type TextTemplate,
  type ValueLink,
  variableKey,
} from '@texivora/kernel';
import type { LinkableVariable } from './variables';

/** Shows stable links by the variable and column names people edit. */
export function writeTemplate(
  template: TextTemplate,
  variables: LinkableVariable[],
) {
  return template
    .map((part) => {
      if (typeof part === 'string') {
        return part;
      }

      const found = variables.find(
        (item) => item.variable.id === part.variable,
      );
      const column = found?.columns.find((item) => item.key === part.column);
      const unique =
        column &&
        found?.columns.filter((item) => item.name === column.name).length === 1;

      return `{${found ? variableKey(found.variable.name) : part.variable}.${unique ? column.name : part.column}}`;
    })
    .join('');
}

/** Reads named placeholders without silently discarding unresolved references. */
export function readTemplate(
  text: string,
  variables: LinkableVariable[],
  previous: TextTemplate = [],
) {
  const parts: TextTemplate = [];
  let offset = 0;
  const remaining = previous.filter(
    (part): part is ValueLink => typeof part !== 'string',
  );

  for (const match of text.matchAll(/\{([^{}]+)\}/g)) {
    const token = match[1]!;
    const dot = token.indexOf('.');
    const name = token.slice(0, dot);
    const field = token.slice(dot + 1);
    const found = variables.find(
      (item) =>
        variableKey(item.variable.name) === variableKey(name) ||
        item.variable.id === name,
    );
    const matches = found?.columns.filter((item) => item.name === field) ?? [];
    const column =
      found?.columns.find((item) => item.key === field) ??
      (matches.length === 1 ? matches[0] : undefined);
    const oldIndex = remaining.findIndex(
      (part) => writeTemplate([part], variables) === match[0],
    );
    const old = oldIndex < 0 ? undefined : remaining.splice(oldIndex, 1)[0];

    if ((!found || !column || dot < 1) && !old) {
      return {
        error: `Unknown value ${match[0]}. Choose a variable and column from Insert value.`,
      };
    }

    if (match.index > offset) {
      parts.push(text.slice(offset, match.index));
    }

    parts.push(old ?? { variable: found!.variable.id, column: column!.key });
    offset = match.index + match[0].length;
  }

  if (offset < text.length) {
    parts.push(text.slice(offset));
  }

  return { template: parts.length ? parts : undefined };
}
