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
import { Textarea } from '@texivora/ui/components/textarea';
import { type ReactNode, useState } from 'react';
import { usePageElement } from '../../-hooks/page-elements';
import { InspectorSection, InspectorSectionTitle } from './inspector-section';
import { withLinkedField } from './links/element-fields';
import { ElementValue } from './links/element-value';
import { FieldControl } from './links/field-control';

type Value = NonNullable<PluginNode['props']>[string];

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
          <ActionRow isSmall key={field.name}>
            <ActionRowTitle>{field.label}</ActionRowTitle>
            <ActionRowAction>
              <ElementValue
                field={field}
                link={node.data?.[field.name]}
                isDisabled={isDisabled}
                onChange={(link) => {
                  setProblem(undefined);
                  onChange(withLinkedField(node, element, field, link));
                }}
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
