import type { ComponentProp, CopyNode, PropValue } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { use, useState } from 'react';
import { copyElementId, withCopyValue } from '../../../-utils/open-copy';
import { PageSourceContext, usePageSource } from '../states/source';
import { CopyDesignContext } from './copy-design';
import { ComponentDesignContext } from './design';
import { PropsEditor } from './props-editor';
import { PropInput } from './value-input';

/** Edits the selected copy's shared props while the page stays on the canvas. */
export function CopyPropsEditor({
  copy,
  onClose,
  onSelect,
}: {
  copy: CopyNode;
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  const page = usePageSource();
  const design = use(CopyDesignContext);
  const [testValues, setTestValues] = useState<
    Record<string, PropValue | null>
  >({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const component = design?.component;
  const document = component?.design;
  const root = document?.nodes.find((node) => node.parentId === null);

  if (!design || !component || !document || !root) {
    return null;
  }

  const { commit, saved } = design;

  function setCopyValue(prop: ComponentProp, value: PropValue | null) {
    const latest = page?.latest();

    latest?.commit({
      ...latest.document,
      nodes: latest.document.nodes.map((node) =>
        node.type === 'component' && node.id === copy.id
          ? withCopyValue(
              node,
              saved?.props.find((item) => item.id === prop.id),
              prop.id,
              value,
            )
          : node,
      ),
    });
  }

  function renderCopyValue(prop: ComponentProp) {
    const persisted = saved?.props.find((item) => item.id === prop.id);

    // Connect data shows and changes a mapped prop's value instead.
    if (!persisted || copy.fill?.props[prop.id]) {
      return null;
    }

    return (
      <PropInput
        component={{ design: document! }}
        prop={{ ...prop, name: 'Value in this copy' }}
        value={copy.props?.[prop.id] ?? persisted.default}
        onChange={(value) => setCopyValue(prop, value)}
      />
    );
  }

  async function save() {
    setSaving(true);
    setError('');

    try {
      await design!.save();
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

  return (
    <ComponentDesignContext
      value={{
        props: component.props,
        setProps: (props) => design.edit({ props }),
        testValues,
        setTestValues,
      }}
    >
      <PageSourceContext
        value={{
          document,
          commit,
          latest: () => ({
            document: design.latest()?.design ?? document,
            commit,
          }),
        }}
      >
        <fieldset className='min-w-0' disabled={saving}>
          <PropsEditor
            node={root}
            onClose={onClose}
            componentName={component.name}
            editingCopy
            copyId={copy.id}
            renderCopyValue={renderCopyValue}
            onPlaced={(id) => onSelect(copyElementId(copy, document, id))}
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
