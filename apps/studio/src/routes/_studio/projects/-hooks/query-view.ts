import { useNavigate, useSearch } from '@tanstack/react-router';
import type { QuerySearch } from '../-utils/query-search';

/**
 * How the open query editor is viewed, from the address of whichever
 * query it edits, and a way to change it there.
 */
export function useQueryView() {
  const { tab, step, apply } = useSearch({ strict: false });
  const navigate = useNavigate();

  function change(next: QuerySearch) {
    void navigate({
      to: '.',
      search: (previous) => ({ ...previous, ...next }),
    });
  }

  return { tab, step, apply, change };
}
