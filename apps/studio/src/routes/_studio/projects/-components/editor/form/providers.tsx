import { useSelector } from '@tanstack/react-store';
import type { ReactNode } from 'react';
import { TokenViewContext } from '../canvas/token-view';
import { CopyDesignContext } from '../components/copy-design';
import { ComponentDesignContext } from '../components/design';
import { useExampleCopy } from '../components/example-copy';
import { HoverDesignContext } from '../hover-design';
import { InspectorSizeClassProvider } from '../override-marker';
import { useEditor } from './editor';
import { useHovered } from './hovered';
import { inspectedSizeClass } from './inspected';
import { useChosenTokenViews } from './token-views';

/** Gives the canvas and the inspector what they read of the editor. */
export function EditorProviders({ children }: { children: ReactNode }) {
  const editor = useEditor();
  const { kind, state, copy, edits, selection } = editor;
  const tokenViews = useChosenTokenViews();
  const hover = useHovered(selection.selected.id, selection.ids.length);
  const props = useSelector(state.design, (design) => design.props);
  const example = useExampleCopy(
    kind === 'component' ? editor.initialPage.id : undefined,
  );
  const component =
    kind === 'component' ? { props, setProps: edits.setProps, example } : null;

  return (
    <InspectorSizeClassProvider value={inspectedSizeClass(editor)}>
      <ComponentDesignContext value={component}>
        <CopyDesignContext value={copy.design}>
          <TokenViewContext value={tokenViews}>
            <HoverDesignContext value={hover}>{children}</HoverDesignContext>
          </TokenViewContext>
        </CopyDesignContext>
      </ComponentDesignContext>
    </InspectorSizeClassProvider>
  );
}
