import type { QueryClient } from '@tanstack/react-query';
import { applicationQueryOptions } from '../../../../-utils/queries';
import { collectionsQueryOptions } from '../../../-utils/collections';
import { backendPart } from '../../../-utils/parts';

/**
 * The collections of the project's Backend, read again when `fresh`, or
 * undefined when it has no Backend.
 */
export async function loadCollections(
  client: QueryClient,
  projectId: string,
  { fresh = false } = {},
) {
  const projects = await client.ensureQueryData(applicationQueryOptions());
  const project = projects.find(({ id }) => id === projectId);
  const backend = project && backendPart(project.parts);

  if (!backend) {
    return undefined;
  }

  const options = collectionsQueryOptions(projectId, backend.id);

  return fresh
    ? await client.fetchQuery(options)
    : await client.ensureQueryData(options);
}
