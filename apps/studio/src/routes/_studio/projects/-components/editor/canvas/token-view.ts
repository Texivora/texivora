import {
  isValueSource,
  type PropLink,
  type ValueLink,
  type ValueSource,
} from '@texivora/kernel';
import { createContext, use } from 'react';
import { usePlaceholders } from './data';

/** What a prop or linked value shows while editing: its name or a sample. */
export type TokenView = 'name' | 'sample';

type TokenViews = {
  /** The header's choice these were made over. Changing it clears them. */
  placeholders: boolean;
  views: Readonly<Record<string, TokenView>>;
};

export const noTokenViews: TokenViews = { placeholders: false, views: {} };

export const TokenViewContext = createContext<{
  chosen: TokenViews;
  setChosen: (chosen: TokenViews) => void;
}>({ chosen: noTokenViews, setChosen: () => undefined });

/** What names a prop or a variable's value, wherever it is shown. */
export function tokenKey(token: PropLink | ValueLink | ValueSource) {
  if (isValueSource(token)) {
    return `source:${JSON.stringify(token)}`;
  }

  return 'prop' in token
    ? `prop:${token.prop}`
    : `value:${token.variable}:${token.column}`;
}

/**
 * How each prop and linked value shows. The Placeholders button sets all of
 * them, and one can be changed on its own after.
 */
export function useTokenViews() {
  const { chosen, setChosen } = use(TokenViewContext);
  const placeholders = usePlaceholders();
  const { views } = chosen;

  return {
    viewOf: (token: PropLink | ValueLink | ValueSource): TokenView =>
      views[tokenKey(token)] ?? (placeholders ? 'name' : 'sample'),
    setView: (token: PropLink | ValueLink, view: TokenView) =>
      setChosen({
        placeholders,
        views: { ...views, [tokenKey(token)]: view },
      }),
  };
}
