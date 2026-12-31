import { useQueryDock } from '../../../-hooks/query-dock';
import { VariableQueryView } from '../../query/variable-query-view';
import { ValueDock } from '../links/value-dock';

/** What the dock below a page shows: a query, or a value of an element. */
export function DockPanel() {
  const { value } = useQueryDock();

  return value ? <ValueDock /> : <VariableQueryView />;
}
