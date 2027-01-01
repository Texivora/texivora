import '@tanstack/react-start/server-only';
import {
  type OperationAction,
  type OperationCategory,
  type OperationInput,
  parseOperationAction,
  parseOperationCategory,
} from '@texivora/backend/private';

/**
 * `createInput('workspaces')` returns a function that takes an action and gives its
 * input type. An unknown category or action throws when the server loads.
 */
function createInput<Category extends OperationCategory>(category: Category) {
  const validCategory = parseOperationCategory(category);

  return <Action extends OperationAction<Category>>(action: Action) => {
    parseOperationAction(validCategory, action);

    // The backend checks the input itself; this only adds its type.
    return (input: OperationInput<Category, Action>) => input;
  };
}

// Created here, not in functions.ts, so that they never reach the browser.
export const getAgentInput = createInput('agents');
export const getWorkspaceInput = createInput('workspaces');
export const getAppearanceInput = createInput('appearance');
export const getApplicationInput = createInput('applications');
export const getInvitationInput = createInput('invitations');
export const getApplicationAccessInput = createInput('applicationAccess');
export const getMemberInput = createInput('members');
export const getProjectInput = createInput('projects');
export const getPartInput = createInput('parts');
export const getPageInput = createInput('pages');
export const getSiteInput = createInput('sites');
export const getDomainInput = createInput('domains');
export const getRedirectInput = createInput('redirects');
export const getActivityInput = createInput('activity');
export const getThemeInput = createInput('themes');
export const getDraftInput = createInput('drafts');
export const getAppDraftInput = createInput('appDrafts');
export const getAssetInput = createInput('assets');
export const getPluginInput = createInput('plugins');
export const getAgentToolInput = createInput('agentTools');
export const getFontInput = createInput('fonts');
export const getIconInput = createInput('icons');
export const getCollectionInput = createInput('collections');
export const getItemInput = createInput('items');
export const getQueryInput = createInput('queries');
export const getSourceInput = createInput('sources');
export const getVariablesInput = createInput('variables');
export const getComponentsInput = createInput('components');
export const getJobInput = createInput('jobs');
