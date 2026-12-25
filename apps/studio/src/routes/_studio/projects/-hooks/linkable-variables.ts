import { getRouteApi } from '@tanstack/react-router';
import { pageVariables } from '@texivora/kernel';
import { useProjectSession } from '../../-utils/studio-session';
import {
  type LinkableVariable,
  variableColumns,
  variableSql,
} from '../-utils/variables';
import { useCollections } from './collections';
import { useEditedPage } from './edited-page';
import { useVariables } from './variables';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Available variables and the columns their applied drafts currently return. */
export function useLinkableVariables(): LinkableVariable[] {
  const { projectId } = projectRoute.useParams();
  const page = useEditedPage();
  const variables = useVariables();
  const collections = useCollections();
  const drafts = useProjectSession(projectId, 'variables');

  return pageVariables(variables.document, page).map((variable) => ({
    variable,
    ...variableColumns(
      variable,
      drafts?.[variable.id]?.applied ?? variableSql(variable, collections),
      collections,
    ),
  }));
}
