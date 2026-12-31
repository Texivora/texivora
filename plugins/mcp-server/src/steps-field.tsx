import type { ToolStep } from '@texivora/core-plugin';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { X } from 'lucide-react';
import { fieldsOf, newStep, type Part, partKey, partOf } from './fields';
import { type EarlierStep, ValueField } from './value-field';

/** Chooses what a step does, from everything that plugins let someone do. */
function PartChoice({
  label,
  value,
  parts,
  placeholder,
  onChoose,
}: {
  label: string;
  value?: string | undefined;
  parts: readonly Part[];
  placeholder: string;
  onChoose: (part: Part) => void;
}) {
  const plugins = [...new Set(parts.map(({ plugin }) => plugin))];

  function keyOf({ plugin, kind, name }: Part) {
    return partKey({ pluginId: plugin.id, kind, name });
  }

  return (
    <Select
      value={value ?? ''}
      onValueChange={(key) => {
        const part = parts.find((other) => keyOf(other) === key);

        if (part) {
          onChoose(part);
        }
      }}
    >
      <SelectTrigger aria-label={label} className='w-full min-w-0'>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position='popper'>
        {plugins.map((plugin) => (
          <SelectGroup key={plugin.id}>
            <SelectLabel>{plugin.name}</SelectLabel>
            {parts
              .filter((part) => part.plugin === plugin)
              .map((part) => (
                <SelectItem key={keyOf(part)} value={keyOf(part)}>
                  {part.label}
                </SelectItem>
              ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

function StepCard({
  projectId,
  number,
  step,
  steps,
  parts,
  onChange,
  onRemove,
}: {
  projectId: string;
  number: number;
  step: ToolStep;
  steps: readonly ToolStep[];
  parts: readonly Part[];
  onChange: (step: ToolStep) => void;
  onRemove: () => void;
}) {
  const part = partOf(step, parts);
  const others = steps.filter(({ id }) => id !== step.id);
  const earlier = steps
    .slice(0, number - 1)
    .flatMap((other, index): EarlierStep[] => {
      const otherPart = partOf(other, parts);

      return otherPart?.output
        ? [{ id: other.id, label: `step ${index + 1}`, part: otherPart }]
        : [];
    });
  const fields = fieldsOf(part?.input);

  return (
    <li
      aria-label={`Step ${number}`}
      className='space-y-4 rounded-lg border p-4'
    >
      <div className='flex items-center gap-2'>
        <span className='text-sm font-medium tabular-nums'>{number}.</span>
        <PartChoice
          label={`What step ${number} does`}
          value={part && partKey(step)}
          parts={parts}
          placeholder='Choose something else'
          onChoose={(chosen) => onChange(newStep(chosen, step.id, others))}
        />
        <Button
          type='button'
          variant='ghost'
          size='icon-sm'
          aria-label={`Remove step ${number}`}
          onClick={onRemove}
        >
          <X />
        </Button>
      </div>
      {!part && (
        <Alert variant='warning'>
          <AlertDescription>
            What this step did is not there any more, or you can’t do it. Agents
            don’t get this tool until you choose something else.
          </AlertDescription>
        </Alert>
      )}
      {fields.map((field) => (
        <ValueField
          key={field.name}
          projectId={projectId}
          pluginId={step.pluginId}
          field={field}
          value={step.values[field.name]}
          earlier={earlier}
          steps={steps}
          onChange={(value) => {
            const { [field.name]: _, ...rest } = step.values;
            onChange({
              ...step,
              values: value ? { ...rest, [field.name]: value } : rest,
            });
          }}
        />
      ))}
    </li>
  );
}

/** What a tool does, one step after the other. */
export function StepsField({
  projectId,
  steps,
  parts,
  onChange,
}: {
  projectId: string;
  steps: readonly ToolStep[];
  parts: readonly Part[];
  onChange: (steps: ToolStep[]) => void;
}) {
  return (
    <>
      {steps.length > 0 && (
        <ol className='space-y-3'>
          {steps.map((step, index) => (
            <StepCard
              key={step.id}
              projectId={projectId}
              number={index + 1}
              step={step}
              steps={steps}
              parts={parts}
              onChange={(next) => onChange(steps.with(index, next))}
              onRemove={() => onChange(steps.toSpliced(index, 1))}
            />
          ))}
        </ol>
      )}
      {steps.length < 10 && (
        <PartChoice
          label='Add a step'
          parts={parts}
          placeholder='Add a step'
          onChoose={(part) =>
            onChange([...steps, newStep(part, crypto.randomUUID(), steps)])
          }
        />
      )}
    </>
  );
}
