import type { ComponentProp, PropValue } from '@texivora/kernel';
import { createContext, use } from 'react';

/**
 * The props of the component whose main design the editor shows, and how
 * to change them with the design.
 */
type ComponentDesign = {
  props: ComponentProp[];
  showPropNames?: boolean;
  setProps: (props: ComponentProp[]) => void;
  testValues: Record<string, PropValue | null>;
  setTestValues: (values: Record<string, PropValue | null>) => void;
};

export const ComponentDesignContext = createContext<ComponentDesign | null>(
  null,
);

/** The component being designed; editing a page, none. */
export function useComponentDesign() {
  return use(ComponentDesignContext);
}
