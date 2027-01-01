import type { ToolStep, ToolValue } from '@texivora/core-plugin';
import {
  Field,
  FieldDescription,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@texivora/ui/components/input-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Textarea } from '@texivora/ui/components/textarea';
import { useId } from 'react';
import { AllowedFiles } from './allowed-files';
import {
  askedValue,
  canBeFixed,
  fieldsOf,
  isFile,
  type Part,
  type PartField,
} from './fields';
import { useToolChoices } from './use-tools';

type FixedValue = Extract<ToolValue, { from: 'fixed' }>['value'];
/** A step before this one, whose result this one can use. */
export type EarlierStep = { id: string; label: string; part: Part };

function Choice({
  label,
  value,
  options,
  placeholder = 'Choose',
  onChange,
}: {
  label: string;
  value: string | undefined;
  options: readonly { value: string; label: string }[];
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value ?? ''} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className='w-full min-w-0'>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Something that the project has, such as one of its files. */
function ProjectChoice({
  projectId,
  pluginId,
  label,
  from,
  value,
  onChange,
}: {
  projectId: string;
  pluginId: string;
  label: string;
  from: NonNullable<PartField['chosenFrom']>;
  value: FixedValue | undefined;
  onChange: (value: string) => void;
}) {
  const { data, isPending } = useToolChoices(projectId, pluginId, from);

  return (
    <Choice
      label={label}
      value={typeof value === 'string' ? value : undefined}
      options={data ?? []}
      placeholder={
        isPending || data?.length ? 'Choose' : 'There is nothing to choose yet'
      }
      onChange={onChange}
    />
  );
}

/** Sets a value for every time that the tool is used. */
function FixedInput({
  projectId,
  pluginId,
  label,
  field,
  value,
  onChange,
}: {
  projectId: string;
  pluginId: string;
  label: string;
  field: PartField;
  value: FixedValue | undefined;
  onChange: (value: FixedValue) => void;
}) {
  if (field.chosenFrom) {
    return (
      <ProjectChoice
        projectId={projectId}
        pluginId={pluginId}
        label={label}
        from={field.chosenFrom}
        value={value}
        onChange={onChange}
      />
    );
  }

  if (field.enum) {
    const options = field.enum;

    return (
      <Choice
        label={label}
        value={value === undefined ? undefined : String(value)}
        options={options.map((option) => ({
          value: String(option),
          label: String(option),
        }))}
        onChange={(chosen) =>
          onChange(
            options.find((option) => String(option) === chosen) ?? chosen,
          )
        }
      />
    );
  }

  switch (field.type) {
    case 'boolean':
      return (
        <Choice
          label={label}
          value={value === undefined ? undefined : String(value)}
          options={[
            { value: 'true', label: 'Yes' },
            { value: 'false', label: 'No' },
          ]}
          onChange={(chosen) => onChange(chosen === 'true')}
        />
      );
    case 'number':
    case 'integer':
      return (
        <Input
          type='number'
          aria-label={label}
          value={typeof value === 'number' ? value : ''}
          onChange={({ target }) =>
            onChange(
              Number.isNaN(target.valueAsNumber) ? '' : target.valueAsNumber,
            )
          }
        />
      );
    default:
      return (
        <Textarea
          aria-label={label}
          rows={1}
          className='min-h-9'
          value={typeof value === 'string' ? value : ''}
          onChange={({ target }) => onChange(target.value)}
        />
      );
  }
}

const left = 'left-out';
const whole = 'everything';

/** Where a step gets one of its values from, and what that is. */
export function ValueField({
  projectId,
  pluginId,
  field,
  value,
  earlier,
  steps,
  onChange,
}: {
  projectId: string;
  pluginId: string;
  field: PartField;
  /** Without one, the plugin decides. */
  value: ToolValue | undefined;
  earlier: readonly EarlierStep[];
  steps: readonly ToolStep[];
  onChange: (value: ToolValue | undefined) => void;
}) {
  const id = useId();
  const source = value?.from === 'step' ? `step ${value.step}` : value?.from;
  const options = [
    ...(field.isRequired ? [] : [{ value: left, label: 'Leave it out' }]),
    { value: 'agent', label: 'The agent gives it' },
    ...(canBeFixed(field)
      ? [{ value: 'fixed', label: 'Always the same' }]
      : []),
    ...earlier.map((step) => ({
      value: `step ${step.id}`,
      label: `From ${step.label}`,
    })),
  ];

  function changeSource(next: string) {
    switch (next) {
      case left:
        return onChange(undefined);
      case 'agent':
        return onChange(askedValue(field, steps));
      case 'fixed':
        return onChange({ from: 'fixed', value: '' });
      default:
        return onChange({ from: 'step', step: next.slice('step '.length) });
    }
  }

  const results =
    value?.from === 'step'
      ? fieldsOf(earlier.find((step) => step.id === value.step)?.part.output)
      : [];

  return (
    <Field role='group' aria-labelledby={id} className='gap-2'>
      <div>
        <FieldLabel asChild>
          <span id={id}>{field.label}</span>
        </FieldLabel>
        {field.description && (
          <FieldDescription className='text-xs'>
            {field.description}
          </FieldDescription>
        )}
      </div>
      <div className='grid gap-2 sm:grid-cols-2'>
        <Choice
          label={`Where ${field.label} comes from`}
          value={source ?? left}
          options={options}
          onChange={changeSource}
        />
        {value?.from === 'agent' && (
          <InputGroup>
            <InputGroupAddon>called</InputGroupAddon>
            <InputGroupInput
              aria-label={`What agents call ${field.label}`}
              value={value.name}
              maxLength={40}
              onChange={({ target }) =>
                onChange({ ...value, name: target.value })
              }
            />
          </InputGroup>
        )}
        {value?.from === 'fixed' && (
          <FixedInput
            projectId={projectId}
            pluginId={pluginId}
            label={field.label}
            field={field}
            value={value.value === '' ? undefined : value.value}
            onChange={(next) => onChange({ from: 'fixed', value: next })}
          />
        )}
        {value?.from === 'step' && results.length > 0 && (
          <Choice
            label={`What ${field.label} takes from it`}
            value={value.field ?? whole}
            options={[
              { value: whole, label: 'All of it' },
              ...results.map(({ name, label }) => ({ value: name, label })),
            ]}
            onChange={(next) =>
              onChange({
                from: 'step',
                step: value.step,
                ...(next !== whole && { field: next }),
              })
            }
          />
        )}
      </div>
      {value?.from === 'agent' && (
        <Input
          aria-label={`What agents should know about ${field.label}`}
          placeholder='What agents should know about it (optional)'
          maxLength={300}
          value={value.description ?? ''}
          onChange={({ target }) => {
            const { description: _, ...rest } = value;
            onChange(
              target.value ? { ...rest, description: target.value } : rest,
            );
          }}
        />
      )}
      {value?.from === 'agent' && isFile(field) && (
        <AllowedFiles
          value={value.allowedFiles ?? ''}
          onChange={(allowedFiles) => {
            const { allowedFiles: _, ...rest } = value;
            onChange(allowedFiles ? { ...rest, allowedFiles } : rest);
          }}
        />
      )}
    </Field>
  );
}
