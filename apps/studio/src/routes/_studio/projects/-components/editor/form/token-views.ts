import { useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { noTokenViews } from '../canvas/token-view';

/**
 * The editor's choices of how props and linked values show, for
 * TokenViewContext. The header's button sets all, over earlier choices.
 */
export function useChosenTokenViews() {
  const placeholders = useSearch({ strict: false }).placeholders === true;
  const [chosen, setChosen] = useState(noTokenViews);

  if (chosen.placeholders !== placeholders) {
    setChosen({ placeholders, views: {} });
  }

  return { chosen, setChosen };
}
