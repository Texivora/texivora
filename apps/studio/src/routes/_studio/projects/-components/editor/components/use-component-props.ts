import type { Component, ComponentProp, PageDocument } from '@texivora/kernel';
import { use } from 'react';
import { CopyDesignContext } from './copy-design';
import { useComponentDesign } from './design';

type EditedProps = {
  props: ComponentProp[];
  design: Pick<Component, 'design'> | undefined;
  setProps: (props: ComponentProp[]) => void;
};

/**
 * The props that texts being edited can show, and how to change them: those
 * of the main design, or of the component whose copy is selected.
 */
export function useComponentProps(document?: PageDocument): EditedProps {
  const design = useComponentDesign();
  const copy = use(CopyDesignContext);

  // A copy inside a main design edits its own component.
  if (copy?.component) {
    const { component } = copy;

    return {
      props: component.props,
      design: component,
      setProps: (props) => copy.edit({ props }),
    };
  }

  return {
    props: design?.props ?? [],
    design: document && { design: document },
    setProps: (props) => design?.setProps(props),
  };
}
