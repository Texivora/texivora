import { useQueryClient } from '@tanstack/react-query';
import type {
  Component,
  ComponentProp,
  CopyNode,
  PageDocument,
  PropValue,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { useEffect, useState } from 'react';
import { syncProps } from '../../../-utils/component-props';
import { saveComponentDesign } from '../../../-utils/components';
import { PageSourceContext, usePageSource } from '../states/source';
import { ComponentDesignContext } from './design';
import { PropsEditor } from './props-editor';
import { PropInput } from './value-input';

/** Edits the selected copy's shared props while the page stays on the canvas. */
export function CopyPropsEditor({
  component,
  copy,
  projectId,
  onClose,
  onDraftChange,
}: {
  component: Component;
  copy: CopyNode;
  projectId: string;
  onClose: () => void;
  onDraftChange: (component: Component | undefined) => void;
}) {
  const client = useQueryClient();
  const page = usePageSource();
  const [loaded] = useState(component);
  const [document, setDocument] = useState(component.design);
  const [props, setProps] = useState(component.props);
  const [testValues, setTestValues] = useState<
    Record<string, PropValue | null>
  >({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const root = document.nodes.find((node) => node.parentId === null);

  useEffect(() => {
    onDraftChange({ ...loaded, design: document, props });
  }, [document, loaded, onDraftChange, props]);

  useEffect(() => () => onDraftChange(undefined), [onDraftChange]);

  function commit(next: PageDocument) {
    setDocument(next);

    return true;
  }

  function setCopyValue(prop: ComponentProp, value: PropValue | null) {
    const latest = page?.latest();

    if (!latest) {
      return;
    }

    latest.commit({
      ...latest.document,
      nodes: latest.document.nodes.map((node) => {
        if (node.type !== 'component' || node.id !== copy.id) {
          return node;
        }

        const { [prop.id]: _, ...others } = node.props ?? {};
        const savedProp = loaded.props.find((item) => item.id === prop.id);
        const same =
          JSON.stringify(value) === JSON.stringify(savedProp?.default);

        return {
          ...node,
          props:
            value === null || same ? others : { ...others, [prop.id]: value },
        };
      }),
    });
  }

  function renderCopyValue(prop: ComponentProp) {
    const persisted = loaded.props.find((item) => item.id === prop.id);
    const mapping = copy.fill?.props[prop.id];

    if (!persisted) {
      return null;
    }

    return (
      <section
        aria-label='This copy'
        className='grid gap-2 border-b px-3 pb-3 text-xs'
      >
        <h2 className='font-semibold'>This copy</h2>
        {mapping ? (
          <p className='text-muted-foreground'>Mapped from {mapping.column}.</p>
        ) : (
          <PropInput
            component={{ design: document }}
            prop={prop}
            value={copy.props?.[prop.id] ?? persisted.default}
            onChange={(value) => setCopyValue(prop, value)}
          />
        )}
      </section>
    );
  }

  async function save() {
    setSaving(true);
    setError('');

    try {
      await saveComponentDesign(
        client,
        projectId,
        loaded.id,
        {
          name: loaded.name,
          ...syncProps(document, props),
        },
        { name: loaded.name, design: loaded.design, props: loaded.props },
      );
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to save component props.',
      );
    } finally {
      setSaving(false);
    }
  }

  if (!root) {
    return null;
  }

  return (
    <ComponentDesignContext
      value={{ props, setProps, testValues, setTestValues }}
    >
      <PageSourceContext
        value={{ document, commit, latest: () => ({ document, commit }) }}
      >
        <fieldset className='min-w-0' disabled={saving}>
          <PropsEditor
            node={root}
            onClose={onClose}
            componentName={loaded.name}
            editingCopy
            copyId={copy.id}
            renderCopyValue={renderCopyValue}
          />
          <div className='grid gap-2 border-t p-3'>
            {error && (
              <p role='alert' className='text-xs text-destructive'>
                {error}
              </p>
            )}
            <Button
              type='button'
              size='sm'
              title='Applies to every copy'
              onClick={() => void save()}
            >
              Save props
            </Button>
          </div>
        </fieldset>
      </PageSourceContext>
    </ComponentDesignContext>
  );
}
