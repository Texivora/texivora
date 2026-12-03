import { createServerFn } from '@tanstack/react-start';
import type {
  OperationAction,
  OperationCategory,
  OperationInput,
} from '@texivora/backend/private';
import { getOperations } from './backend';

// The backend checks every input again at run time; this only adds its type.
function inputOf<
  Category extends OperationCategory,
  Action extends OperationAction<Category>,
>(_category: Category, _action: Action) {
  return (input: OperationInput<Category, Action>) => input;
}

export const getSession = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().session.get(),
);

export const getFeedbackAccess = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().feedback.getAccess(),
);

export const listWorkspaces = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().workspaces.list(),
);

export const listApplications = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().applications.list(),
);

export const searchWorkspaceSettings = createServerFn({ method: 'GET' })
  .validator(inputOf('workspaces', 'search'))
  .handler(({ data }) => getOperations().workspaces.search(data));

export const searchApplicationSettings = createServerFn({ method: 'GET' })
  .validator(inputOf('applications', 'search'))
  .handler(({ data }) => getOperations().applications.search(data));

export const saveWorkspace = createServerFn({ method: 'POST' })
  .validator(inputOf('workspaces', 'save'))
  .handler(({ data }) => getOperations().workspaces.save(data));

export const deleteWorkspace = createServerFn({ method: 'POST' })
  .validator(inputOf('workspaces', 'delete'))
  .handler(({ data }) => getOperations().workspaces.delete(data));

export const saveApplication = createServerFn({ method: 'POST' })
  .validator(inputOf('applications', 'save'))
  .handler(({ data }) => getOperations().applications.save(data));

export const setApplicationIconSource = createServerFn({ method: 'POST' })
  .validator(inputOf('applications', 'setIconSource'))
  .handler(({ data }) => getOperations().applications.setIconSource(data));

export const inviteClient = createServerFn({ method: 'POST' })
  .validator(inputOf('invitations', 'create'))
  .handler(({ data }) => getOperations().invitations.create(data));

// POST keeps the token out of server-function URLs.
export const getInvitation = createServerFn({ method: 'POST' })
  .validator(inputOf('invitations', 'get'))
  .handler(({ data }) => getOperations().invitations.get(data));

export const acceptInvitation = createServerFn({ method: 'POST' })
  .validator(inputOf('invitations', 'accept'))
  .handler(({ data }) => getOperations().invitations.accept(data));

export const listApplicationAccess = createServerFn({ method: 'GET' })
  .validator(inputOf('applicationAccess', 'list'))
  .handler(({ data }) => getOperations().applicationAccess.list(data));

export const revokeApplicationAccess = createServerFn({ method: 'POST' })
  .validator(inputOf('applicationAccess', 'revoke'))
  .handler(({ data }) => getOperations().applicationAccess.revoke(data));
