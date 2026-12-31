import {
  chosenFrom,
  type ToolParts,
  type ToolStep,
  type ToolValue,
} from '@texivora/core-plugin';
import { z } from 'zod';

type Plugin = ToolParts['plugins'][number];
export type Part = Plugin['parts'][number] & { plugin: Plugin };

const fieldSchema = z.looseObject({
  type: z.string().optional().catch(undefined),
  title: z.string().optional(),
  description: z.string().optional(),
  enum: z
    .array(z.union([z.string(), z.number()]))
    .optional()
    .catch(undefined),
  pattern: z.string().optional(),
  chosenFrom: chosenFrom.optional().catch(undefined),
});
const objectSchema = z.object({
  properties: z.record(z.string(), fieldSchema).default({}),
  required: z.array(z.string()).default([]),
});

/** One thing that a query or an action takes. */
export type PartField = z.infer<typeof fieldSchema> & {
  name: string;
  label: string;
  isRequired: boolean;
};

/** `isPublic` as `Is public`, for a field that says nothing better. */
function wordsOf(name: string) {
  const words = name.replaceAll(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase();

  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

export function fieldsOf(schema: unknown): PartField[] {
  const { data } = objectSchema.safeParse(schema);

  return Object.entries(data?.properties ?? {}).map(([name, field]) => ({
    ...field,
    // Every file says the same about itself, so its name says more.
    ...(isFile(field) && {
      title: undefined,
      description: 'A file that the agent uploads.',
    }),
    name,
    label: (!isFile(field) && field.title) || wordsOf(name),
    isRequired: data!.required.includes(name),
  }));
}

/** Whether it is a file, which only an agent or an earlier step can give. */
export function isFile({ pattern }: Pick<PartField, 'pattern'>) {
  return pattern === '^[a-f\\d]{64}$';
}

/** Whether someone can set it here, once for every use of the tool. */
export function canBeFixed(field: PartField) {
  return (
    !isFile(field) &&
    (field.chosenFrom !== undefined ||
      field.enum !== undefined ||
      ['string', 'number', 'integer', 'boolean'].includes(field.type ?? ''))
  );
}

export function allParts({ plugins }: ToolParts): Part[] {
  return plugins.flatMap((plugin) =>
    plugin.parts.map((part) => ({ ...part, plugin })),
  );
}

/** Tells one part from all others. */
export function partKey({
  pluginId,
  kind,
  name,
}: Pick<ToolStep, 'pluginId' | 'kind' | 'name'>) {
  return [pluginId, kind, name].join(' ');
}

export function partOf(step: ToolStep, parts: readonly Part[]) {
  return parts.find(
    ({ plugin, kind, name }) =>
      partKey({ pluginId: plugin.id, kind, name }) === partKey(step),
  );
}

/** What agents call a new value: its name, with a number if that is taken. */
function freeName(name: string, steps: readonly ToolStep[]) {
  const taken = new Set(
    steps.flatMap(({ values }) =>
      Object.values(values).flatMap((value) =>
        value.from === 'agent' ? [value.name] : [],
      ),
    ),
  );
  const plain = name.replaceAll(/[^a-z\d_]/gi, '').slice(0, 30) || 'value';

  for (let count = 1; ; count += 1) {
    const free = count === 1 ? plain : `${plain}${count}`;

    if (!taken.has(free)) {
      return free;
    }
  }
}

/** Asks the agent for a value, by a name that no other one has. */
export function askedValue(
  { name }: Pick<PartField, 'name'>,
  steps: readonly ToolStep[],
): ToolValue {
  return { from: 'agent', name: freeName(name, steps) };
}

/** A step that uses this part and asks the agent for all that it needs. */
export function newStep(
  { plugin, kind, name, input }: Part,
  id: string,
  others: readonly ToolStep[],
): ToolStep {
  const step: ToolStep = { id, pluginId: plugin.id, kind, name, values: {} };

  for (const field of fieldsOf(input)) {
    if (field.isRequired) {
      step.values[field.name] = askedValue(field, [...others, step]);
    }
  }

  return step;
}
