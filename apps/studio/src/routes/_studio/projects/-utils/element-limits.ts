import { queryOptions } from '@tanstack/react-query';
import {
  type ElementLimit,
  type PageDocument,
  type PropertyGroup,
  propertyGroup,
} from '@texivora/kernel';
import { listLimits } from '../../../../server/functions';

/** What Studio calls each part of an element, in the order it lists them. */
const partNames: Record<PropertyGroup, string> = {
  text: 'Text',
  colors: 'Colors',
  size: 'Size',
  position: 'Position',
  links: 'Links',
  rest: 'Everything else',
};

/** The same for plugins, which know nothing of what an element is made of. */
export const elementParts = propertyGroup.options.map((name) => ({
  name,
  label: partNames[name],
}));

const listed = new Intl.ListFormat('en');

/** Those parts in words, such as `its text and colors`. */
export function describeParts(groups: ReadonlySet<PropertyGroup>) {
  if (groups.size === propertyGroup.options.length) {
    return 'everything here';
  }

  return `its ${listed.format(
    propertyGroup.options
      .filter((group) => groups.has(group))
      .map((group) =>
        group === 'rest' ? 'other properties' : partNames[group].toLowerCase(),
      ),
  )}`;
}

/** What you can't change in a project that you can otherwise work in. */
export function limitsQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['limits', projectId],
    queryFn: () => listLimits({ data: { projectId } }),
    staleTime: 30_000,
  });
}

/** What you can't change of an element, also because of all that it is in. */
export function limitedGroups(
  { nodes }: PageDocument,
  limits: readonly ElementLimit[],
  elementId: string,
) {
  const groups = new Set<PropertyGroup>();
  let node = nodes.find(({ id }) => id === elementId);

  while (node) {
    const { id, parentId } = node;

    for (const limit of limits) {
      if ((limit.elementId ?? (parentId === null ? id : undefined)) === id) {
        limit.groups.forEach((group) => groups.add(group));
      }
    }

    node = nodes.find((item) => item.id === parentId);
  }

  return groups;
}
