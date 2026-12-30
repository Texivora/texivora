import {
  type ElementField,
  elementProblem,
  type PageElement,
} from '@texivora/editor-plugin/elements';
import type { PluginNode } from '@texivora/kernel';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@texivora/ui/components/select';
import { Switch } from '@texivora/ui/components/switch';
import { Textarea } from '@texivora/ui/components/textarea';
import { type ReactNode, useState } from 'react';
import { usePageElement } from '../../-hooks/page-elements';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from './inspector-row';
import { InspectorSection, InspectorSectionTitle } from './inspector-section';
import { InspectorSelectTrigger } from './inspector-select-trigger';

type Value = NonNullable<PluginNode['props']>[string];

/** What a choice shows when nothing was chosen. */
const usual = 'usual';

function valueOf(field: ElementField, text: string): Value | undefined {
  if (field.type !== 'number') {
    return text === '' && field.isOptional ? undefined : text;
  }

  const number = Number(text);

  return text.trim() === '' || Number.isNaN(number) ? undefined : number;
}

/** One value of an element. The plugin says which there are. */
function FieldControl({
  field,
  value,
  isDisabled,
  onChange,
}: {
  field: ElementField;
  value: Value | undefined;
  isDisabled: boolean;
  onChange: (value: Value | undefined) => void;
}) {
  switch (field.type) {
    case 'switch':
      return (
        <Switch
          aria-label={field.label}
          checked={value === true}
          disabled={isDisabled}
          onCheckedChange={onChange}
        />
      );
    case 'choice':
      return (
        <Select
          value={value === undefined ? usual : String(value)}
          disabled={isDisabled}
          onValueChange={(chosen) =>
            onChange(chosen === usual ? undefined : chosen)
          }
        >
          <InspectorSelectTrigger aria-label={field.label}>
            <SelectValue />
          </InspectorSelectTrigger>
          <SelectContent>
            {field.isOptional && <SelectItem value={usual}>Usual</SelectItem>}
            {field.options.map((option) => (
              <SelectItem key={option} value={option}>
                {option.charAt(0).toUpperCase() + option.slice(1)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    default:
      return (
        <Input
          // Shows the document's value once it changes elsewhere.
          key={String(value)}
          aria-label={field.label}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          defaultValue={value === undefined ? '' : String(value)}
          maxLength={2000}
          disabled={isDisabled}
          className='h-8 text-xs'
          onBlur={(event) => {
            const next = valueOf(field, event.target.value);

            if (next !== value) {
              onChange(next);
            }
          }}
        />
      );
  }
}

/** The CSS of one part, which only changes the element once it is left. */
function PartCss({
  part,
  css,
  isDisabled,
  problemOf,
  onChange,
}: {
  part: string;
  css: string;
  isDisabled: boolean;
  problemOf: (css: string) => string | undefined;
  onChange: (css: string) => void;
}) {
  const [hasProblem, setHasProblem] = useState(false);

  return (
    <div className='space-y-1'>
      <Textarea
        key={css}
        aria-label={`CSS of ${part}`}
        aria-invalid={hasProblem}
        defaultValue={css}
        placeholder={`${part}, such as border-radius: 0;`}
        maxLength={5000}
        disabled={isDisabled}
        spellCheck={false}
        className='min-h-14 px-2 py-1.5 font-mono text-xs md:text-xs'
        onBlur={(event) => {
          const next = event.target.value.trim();
          const isRefused = problemOf(next) !== undefined;
          setHasProblem(isRefused);

          if (!isRefused && next !== css) {
            onChange(next);
          }
        }}
      />
      {hasProblem && (
        <p role='alert' className='text-xs text-destructive'>
          This CSS can’t be used. It can only be about this part, and load no
          files.
        </p>
      )}
    </div>
  );
}

function ElementSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <InspectorSection>
      <InspectorSectionTitle>{title}</InspectorSectionTitle>
      {children}
    </InspectorSection>
  );
}

function ElementSettings({
  node,
  element,
  isDisabled,
  onChange,
}: {
  node: PluginNode;
  element: PageElement;
  isDisabled: boolean;
  onChange: (node: PluginNode) => void;
}) {
  const [problem, setProblem] = useState<string>();

  function withCss(part: string, css: string): PluginNode {
    const { [part]: _, ...others } = node.css ?? {};

    return { ...node, css: css ? { ...others, [part]: css } : others };
  }

  function changeProp({ name, label }: ElementField, value: Value | undefined) {
    const { [name]: _, ...others } = node.props ?? {};
    const next = {
      ...node,
      props: value === undefined ? others : { ...others, [name]: value },
    };
    const isRefused = elementProblem(element, next) !== undefined;
    setProblem(isRefused ? `${label} can’t have this value.` : undefined);

    if (!isRefused) {
      onChange(next);
    }
  }

  return (
    <>
      <ElementSection title={element.label}>
        {element.fields.map((field) => (
          <InspectorRow key={field.name}>
            <InspectorRowLabel>{field.label}</InspectorRowLabel>
            <InspectorRowControl>
              <FieldControl
                field={field}
                value={node.props?.[field.name]}
                isDisabled={isDisabled}
                onChange={(value) => changeProp(field, value)}
              />
            </InspectorRowControl>
          </InspectorRow>
        ))}
        {problem && (
          <p role='alert' className='text-xs text-destructive'>
            {problem}
          </p>
        )}
      </ElementSection>
      {element.parts.length > 0 && (
        <ElementSection title='CSS'>
          {element.parts.map((part) => (
            <PartCss
              key={part}
              part={part}
              css={node.css?.[part] ?? ''}
              isDisabled={isDisabled}
              problemOf={(css) => elementProblem(element, withCss(part, css))}
              onChange={(css) => onChange(withCss(part, css))}
            />
          ))}
        </ElementSection>
      )}
    </>
  );
}

/** What the plugin of an element lets people change about it. */
export function PluginElementInspector({
  node,
  isDisabled,
  onChange,
}: {
  node: PluginNode;
  isDisabled: boolean;
  onChange: (node: PluginNode) => void;
}) {
  const element = usePageElement(node);

  if (!element) {
    return (
      <ElementSection title={node.plugin.name}>
        <p role='alert' className='text-xs text-destructive'>
          The plugin that draws this is not there. Remove the element before
          publishing.
        </p>
      </ElementSection>
    );
  }

  return (
    <ElementSettings
      key={node.id}
      node={node}
      element={element}
      isDisabled={isDisabled}
      onChange={onChange}
    />
  );
}
