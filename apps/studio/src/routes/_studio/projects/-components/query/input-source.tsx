import { useParams } from '@tanstack/react-router';
import type { VariableInput } from '@texivora/kernel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { useVariableDraft } from '../../-hooks/variable-draft';
import { inputSample } from '../../-utils/variables';

const sources = {
  search: 'Search parameter',
  path: 'Path parameter',
  value: 'Fixed value',
} as const satisfies Record<VariableInput['type'], string>;

function isSource(value: string): value is VariableInput['type'] {
  return value in sources;
}

/**
 * Where a variable's parameter gets its value on a published page: the
 * address's search or path, under the parameter's name, or a fixed value.
 * The Data screen's own query has no inputs, so it shows nothing.
 */
export function InputSource({ name }: { name: string }) {
  const { variableId } = useParams({ strict: false });
  const draft = useVariableDraft(variableId);
  const input = draft.inputs[name];

  if (!variableId) {
    return null;
  }

  return (
    <Select
      value={input?.type ?? 'search'}
      onValueChange={(type) => {
        if (!isSource(type)) {
          return;
        }

        const sample = inputSample(input);

        draft.setInput(
          name,
          type === 'value' ? { type, value: sample } : { type, name, sample },
        );
      }}
    >
      <SelectTrigger size='sm' aria-label={`Where :${name} comes from`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(sources).map(([value, label]) => (
          <SelectItem key={value} value={value}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
