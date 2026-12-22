import { useQueryClient } from '@tanstack/react-query';
import type {
  Component,
  ComponentProp,
  CopyNode,
  PageDocument,
  PropValue,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { dequal } from 'dequal';
import {
  type Dispatch,
  type SetStateAction,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { notify } from '../../../../-utils/notify';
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
  onDraftChange: Dispatch<SetStateAction<Component | undefined>>;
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
  const saved = useRef(false);
  const root = document.nodes.find((node) => node.parentId === null);

  const draft = useRef<Component>(undefined);

  useEffect(() => {
    draft.current = { ...loaded, design: document, props };
    onDraftChange(draft.current);
  }, [document, loaded, onDraftChange, props]);

  // Closing the panel or opening another tab keeps what was changed. The
  // canvas shows the draft until the saved component replaces it.
  const leave = useEffectEvent(() => {
    const left = draft.current;

    function clear() {
      onDraftChange((current) => (current === left ? undefined : current));
    }

    if (
      !left ||
      saved.current ||
      dequal(
        { design: left.design, props: left.props },
        { design: loaded.design, props: loaded.props },
      )
    ) {
      clear();

      return;
    }

    void saveDraft(left)
      .catch((cause) =>
        notify.error(
          'Props not saved',
          cause instanceof Error ? cause.message : 'Try the change again.',
        ),
      )
      .finally(clear);
  });

  useEffect(() => () => leave(), []);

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

    // Connect data shows and changes a mapped prop's value instead.
    if (!persisted || copy.fill?.props[prop.id]) {
      return null;
    }

    return (
      <PropInput
        component={{ design: document }}
        prop={{ ...prop, name: 'Value in this copy' }}
        value={copy.props?.[prop.id] ?? persisted.default}
        onChange={(value) => setCopyValue(prop, value)}
      />
    );
  }

  function saveDraft(next: Component) {
    return saveComponentDesign(
      client,
      projectId,
      loaded.id,
      { name: loaded.name, ...syncProps(next.design, next.props) },
      { name: loaded.name, design: loaded.design, props: loaded.props },
    );
  }

  async function save() {
    setSaving(true);
    setError('');

    try {
      await saveDraft({ ...loaded, design: document, props });
      saved.current = true;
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
