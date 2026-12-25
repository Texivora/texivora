import { CopyPropsEditor } from '../components/copy-props-editor';
import { PropsEditor } from '../components/props-editor';
import { useEditor } from './editor';

/** The props of the selected copy, or of the component being designed. */
export function ElementProps({ onClose }: { onClose: () => void }) {
  const { copy, selection, state, onSelection } = useEditor();

  if (copy.copy && copy.design.component) {
    return (
      <CopyPropsEditor
        key={copy.copy.id}
        copy={copy.copy}
        onClose={onClose}
        onSelect={(id) => onSelection([id])}
      />
    );
  }

  return (
    <PropsEditor
      node={selection.selected}
      onClose={onClose}
      componentName={state.values.name}
      onPlaced={(id) => onSelection([id])}
    />
  );
}
