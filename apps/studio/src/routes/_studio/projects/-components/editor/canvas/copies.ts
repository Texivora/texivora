import { getRouteApi, useParams } from '@tanstack/react-router';
import type { Component, PageDocument } from '@texivora/kernel';
import { createContext, use, useMemo } from 'react';
import { useComponents } from '../../../-hooks/components';
import { sizedCopies } from '../../../-utils/size-preview';
import { useSizePreview } from './size';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export const CopyPropsDraftContext = createContext<Component | undefined>(
  undefined,
);

/**
 * The canvas page as its copies draw it, so their contents' data, states
 * and size class resolve as the page's own elements do.
 */
export function useExpandedPage(document: PageDocument, preview: boolean) {
  const { projectId } = projectRoute.useParams();
  const { partId } = useParams({ strict: false });
  const { size, base } = useSizePreview(projectId, partId ?? '');
  const { document: components } = useComponents();
  const draft = use(CopyPropsDraftContext);

  const designs = useMemo(
    () =>
      preview
        ? components.components
        : components.components.map((saved) => {
            const editing = saved.id === draft?.id;
            const component = editing ? draft : saved;
            const names = new Map(
              component.props.map((prop) => [prop.id, prop.name]),
            );

            return {
              ...component,
              design: {
                ...component.design,
                nodes: component.design.nodes.map((node) => {
                  const name = node.bind?.text && names.get(node.bind.text);

                  return name && 'text' in node && (editing || !node.text)
                    ? { ...node, text: `{${name}}` }
                    : node;
                }),
              },
            };
          }),
    [components, draft, preview],
  );

  return useMemo(
    () => sizedCopies(document, designs, size, base),
    [document, designs, size, base],
  );
}
