import {
  ActionRow,
  ActionRowAction,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import {
  type ElementField,
  elementProblem,
  type PageElement,
} from '@texivora/editor-plugin/elements';
import type { PluginNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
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
import { AssetPicker } from '../assets/picker';
import { AssetThumbnail } from '../assets/thumbnail';
import { InspectorSection, InspectorSectionTitle } from './inspector-section';
import { InspectorSelectTrigger } from './inspector-select-trigger';
import { ElementValue } from './links/element-value';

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

/** An image of the library, chosen there. */
function ImageControl({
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
  const [isPicking, setIsPicking] = useState(false);
  const chosen = typeof value === 'object' ? value : undefined;

  return (
    <div className='flex items-center justify-end gap-1.5'>
      {chosen && (
        <AssetThumbnail
          assetId={chosen.assetId}
          label={field.label}
          onRemove={
            field.isOptional && !isDisabled
              ? () => onChange(undefined)
              : undefined
          }
        />
      )}
      <AssetPicker
        open={isPicking}
        onOpenChange={setIsPicking}
        onPick={({ assetId }) => {
          setIsPicking(false);
          onChange({ type: 'asset', assetId });
        }}
      >
        <Button
          type='button'
          size='sm'
          variant='outline'
          aria-label={`${chosen ? 'Replace' : 'Choose'} ${field.label}`}
          disabled={isDisabled}
        >
          {chosen ? 'Replace' : 'Choose'}
        </Button>
      </AssetPicker>
    </div>
  );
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
    case 'image':
      return (
        <ImageControl
          field={field}
          value={value}
          isDisabled={isDisabled}
          onChange={onChange}
        />
      );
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

  /**
   * Its own value stays, for rows without one. Only the words that a new
   * element starts with go, as nobody chose those.
   */
  function changeLink(
    { name, isOptional }: ElementField,
    link: NonNullable<PluginNode['data']>[string] | undefined,
  ) {
    const { data = {}, ...rest } = node;
    const { [name]: _, ...links } = data;
    const { [name]: own, ...props } = node.props ?? {};
    const next = link ? { ...links, [name]: link } : links;
    setProblem(undefined);
    onChange({
      ...rest,
      props:
        link && isOptional && own === element.starts.props[name]
          ? props
          : { ...props, ...(own !== undefined && { [name]: own }) },
      ...(Object.keys(next).length > 0 && { data: next }),
    });
  }

  return (
    <>
      <ElementSection title={element.label}>
        {element.fields.map((field) => (
          <ActionRow isSmall key={field.name}>
            <ActionRowTitle>{field.label}</ActionRowTitle>
            <ActionRowAction>
              <ElementValue
                field={field}
                link={node.data?.[field.name]}
                isDisabled={isDisabled}
                onChange={(link) => changeLink(field, link)}
              >
                <FieldControl
                  field={field}
                  value={node.props?.[field.name]}
                  isDisabled={isDisabled}
                  onChange={(value) => changeProp(field, value)}
                />
              </ElementValue>
            </ActionRowAction>
          </ActionRow>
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
