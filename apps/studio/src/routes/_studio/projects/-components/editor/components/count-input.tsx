import { inputNumber } from '../../../-utils/number-input';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from '../inspector-row';
import { NumberInput } from '../number-input';

/** A labelled whole number of at least one; empty means no set number. */
export function CountInput({
  label,
  placeholder,
  max,
  required = false,
  value,
  onChange,
}: {
  label: string;
  /** What an empty field does. */
  placeholder: string;
  max: number;
  required?: boolean;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <InspectorRow>
      <InspectorRowLabel>{label}</InspectorRowLabel>
      <InspectorRowControl>
        <NumberInput
          aria-label={label}
          min={1}
          max={max}
          step={1}
          placeholder={placeholder}
          value={value ?? ''}
          onChange={(event) => {
            const next = inputNumber(event.currentTarget);

            if (next !== undefined && Number.isInteger(next)) {
              onChange(next);
            } else if (event.currentTarget.value === '' && !required) {
              onChange(undefined);
            }
          }}
        />
      </InspectorRowControl>
    </InspectorRow>
  );
}
