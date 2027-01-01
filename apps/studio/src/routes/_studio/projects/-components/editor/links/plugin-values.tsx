import { useValueSources } from '../../../-hooks/value-sources';
import { SourceGroup } from './source-group';

/** The values that plugins give, for a list of values to choose from. */
export function PluginValues({
  onChoose,
}: {
  onChoose: (offer: ReturnType<typeof useValueSources>[number]) => void;
}) {
  return <SourceGroup offers={useValueSources()} onChoose={onChoose} />;
}
