import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import {
  brokenCopy,
  brokenDesign,
  brokenLimit,
  type Component,
  ElementLimitedError,
  elementLimits,
  type PageDocument,
  type PageNode,
  type PropertyGroup,
} from '@texivora/kernel';
import type { listLimits } from '../../../../server/functions';
import { notify } from '../../-utils/notify';
import { limitedGroups, limitsQueryOptions } from '../-utils/element-limits';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const noLimits: Awaited<ReturnType<typeof listLimits>> = [];

/**
 * What you have to leave as it is in a page or a component. The server refuses
 * the same, and this says so before you save.
 */
export function useElementLimits(resourceId: string) {
  const { projectId } = projectRoute.useParams();
  const { data = noLimits } = useQuery(limitsQueryOptions(projectId));
  const limits = elementLimits(data, resourceId);

  function refuse(node: PageNode | undefined) {
    if (node) {
      const { message } = new ElementLimitedError({
        name: node.name ?? node.type,
      });
      notify.error('Locked', message, 'locked');
    }

    return !node;
  }

  return {
    limits,
    /** Whether you can't change `group` of an element. */
    isLimited: (
      document: PageDocument,
      elementId: string,
      group: PropertyGroup,
    ) => limitedGroups(document, limits, elementId).has(group),
    /** Whether a change keeps what it has to. If not, it says so. */
    keeps: (before: PageDocument, after: PageDocument) =>
      refuse(brokenLimit(before, after, limits)),
    /** The same for a change to a component of which `document` has copies. */
    keepsCopies: (
      document: PageDocument,
      components: readonly Component[],
      changed: Component,
    ) => {
      const before = components.find(({ id }) => id === changed.id);

      return (
        !before ||
        refuse(
          brokenDesign(before, changed, elementLimits(data, changed.id)) ??
            brokenCopy(
              document,
              limits,
              components,
              components.map((item) =>
                item.id === changed.id ? changed : item,
              ),
            ),
        )
      );
    },
  };
}
