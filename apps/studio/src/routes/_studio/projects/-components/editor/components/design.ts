import type { ComponentProp, CopyNode } from '@texivora/kernel';
import { createContext, use } from 'react';

/**
 * The props of the component whose main design the editor shows, and how
 * to change them with the design.
 */
type ComponentDesign = {
  props: ComponentProp[];
  setProps: (props: ComponentProp[]) => void;
  /**
   * A copy whose values stand in for props without a sample, so the design
   * looks as it does in use.
   */
  example?: CopyNode | undefined;
};

export const ComponentDesignContext = createContext<ComponentDesign | null>(
  null,
);

/** The component being designed; editing a page, none. */
export function useComponentDesign() {
  return use(ComponentDesignContext);
}
