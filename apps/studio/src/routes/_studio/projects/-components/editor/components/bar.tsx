import { getRouteApi, Link } from '@tanstack/react-router';
import {
  type CopyNode,
  componentName,
  freeComponentName,
  makeComponent,
  type PageNode,
} from '@texivora/kernel';
import { dequal } from 'dequal';
import { Component as ComponentIcon, PencilRuler } from 'lucide-react';
import { notify } from '../../../../-utils/notify';
import { useComponents, useSaveComponents } from '../../../-hooks/components';
import { useElementLimits } from '../../../-hooks/element-limits';
import { useProjectPermission } from '../../../-hooks/project-access';
import { BarButton } from '../bar-button';
import { usePageSource } from '../states/source';
import { useComponentDesign } from './design';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);

/**
 * The selected element's component action in its action bar: opening a copy's
 * main design, or on a page, making a component from anything else.
 */
export function ComponentActions({ node }: { node: PageNode }) {
  const design = useComponentDesign();
  const canEdit = useProjectPermission('editor.editComponents');

  if (!canEdit) {
    return null;
  }

  if (node.type === 'component') {
    return <EditComponent node={node} />;
  }

  return design ? null : <MakeComponent node={node} />;
}

/** Makes a component of the element; a copy takes its place. */
function MakeComponent({ node }: { node: PageNode }) {
  const source = usePageSource();
  const { partId, pageId } = pageRoute.useParams();
  const limits = useElementLimits(pageId);
  const { document: components, loaded } = useComponents();
  const save = useSaveComponents();
  const parent = source?.document.nodes.find(
    (item) => item.id === node.parentId,
  );

  if (
    !source ||
    node.parentId === null ||
    (parent?.type === 'rectangle' && parent.operation)
  ) {
    return null;
  }

  async function make() {
    if (!source) {
      return;
    }

    const wanted = node.name ?? 'Component';
    const name = freeComponentName(
      components,
      componentName.safeParse(wanted).success ? wanted : 'Component',
    );
    const made = makeComponent(source.document, node.id, {
      id: crypto.randomUUID(),
      name,
      partId,
    });

    if (!made) {
      notify.error('Component not made', 'This element cannot be one.');

      return;
    }

    // Before the component is saved, which the page would then not have.
    if (!limits.keeps(source.document, made.page)) {
      return;
    }

    await save.mutateAsync((document) => ({
      ...document,
      components: [...document.components, made.component],
    }));

    // The page may have changed while the component saved, so the copy
    // replaces the element in the page as it is now, when it is unchanged.
    const now = source.latest();
    const placed = makeComponent(now.document, node.id, {
      id: made.component.id,
      name,
      partId,
    });

    if (!placed || !dequal(placed.component, made.component)) {
      notify.error(
        `${name} made`,
        'The element changed while it was saved, so it was left in place.',
      );

      return;
    }

    if (now.commit(placed.page)) {
      notify.success(
        `${name} made`,
        'Save the page to keep the copy in its place.',
      );
    }
  }

  return (
    <BarButton
      label='Make component'
      disabled={!loaded || save.isPending}
      onClick={() => void make().catch(() => undefined)}
    >
      <ComponentIcon />
    </BarButton>
  );
}

/** Opens the copy's main design in the editor. */
function EditComponent({ node }: { node: CopyNode }) {
  return (
    <BarButton label='Edit component' asChild>
      <Link
        to='.'
        search={(previous) => ({
          ...previous,
          component: node.component,
          state: undefined,
          stateOwner: undefined,
        })}
      >
        <PencilRuler />
      </Link>
    </BarButton>
  );
}
