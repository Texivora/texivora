import type { CopyNode } from '@texivora/kernel';
import { useEffect, useEffectEvent } from 'react';
import { drawProps } from '../../../-utils/prop-elements';
import type { LinkableVariable } from '../../../-utils/variables';
import type { useCopyDesign } from './copy-design';

/**
 * Keeps the props a copy fills from image columns drawn by images. A prop is
 * placed as a text, before or after it is mapped, and a text cannot show one.
 */
export function useDrawnProps({
  copy,
  design,
  variables,
  enabled,
}: {
  copy: CopyNode | undefined;
  design: ReturnType<typeof useCopyDesign>;
  variables: readonly LinkableVariable[];
  enabled: boolean;
}) {
  const { component } = design;
  const fill = copy?.fill;
  const columns = variables.find(
    (item) => item.variable.id === fill?.variable,
  )?.columns;
  const next =
    enabled && component && columns
      ? drawProps(
          component.design,
          component.props.filter((prop) =>
            columns.some(
              (column) =>
                column.type === 'image' &&
                column.key === fill?.props[prop.id]?.column,
            ),
          ),
        )
      : component?.design;
  const pending = next !== component?.design;
  const draw = useEffectEvent(() => {
    if (next) {
      design.edit({ design: next });
    }
  });

  useEffect(() => {
    if (pending) {
      draw();
    }
  }, [pending]);
}
