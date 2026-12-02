import { createServerFn } from '@tanstack/react-start';
import type { OperationInput, OperationName } from '@texivora/backend/private';
import { callBackend } from './backend';

// The backend checks every input again at run time; this only adds its type.
function inputOf<Name extends OperationName>(_name: Name) {
  return (input: OperationInput<Name>) => input;
}

export const getSession = createServerFn({ method: 'GET' }).handler(() =>
  callBackend('getSession', undefined),
);

export const getFeedbackAccess = createServerFn({ method: 'GET' }).handler(() =>
  callBackend('getFeedbackAccess', undefined),
);

export const listWorkspaces = createServerFn({ method: 'GET' }).handler(() =>
  callBackend('listWorkspaces', undefined),
);

export const listApplications = createServerFn({ method: 'GET' }).handler(() =>
  callBackend('listApplications', undefined),
);

export const searchWorkspaceSettings = createServerFn({ method: 'GET' })
  .validator(inputOf('searchWorkspaceSettings'))
  .handler(({ data }) => callBackend('searchWorkspaceSettings', data));

export const searchApplicationSettings = createServerFn({ method: 'GET' })
  .validator(inputOf('searchApplicationSettings'))
  .handler(({ data }) => callBackend('searchApplicationSettings', data));

export const saveWorkspace = createServerFn({ method: 'POST' })
  .validator(inputOf('saveWorkspace'))
  .handler(({ data }) => callBackend('saveWorkspace', data));

export const deleteWorkspace = createServerFn({ method: 'POST' })
  .validator(inputOf('deleteWorkspace'))
  .handler(({ data }) => callBackend('deleteWorkspace', data));

export const saveApplication = createServerFn({ method: 'POST' })
  .validator(inputOf('saveApplication'))
  .handler(({ data }) => callBackend('saveApplication', data));

export const setApplicationIconSource = createServerFn({ method: 'POST' })
  .validator(inputOf('setApplicationIconSource'))
  .handler(({ data }) => callBackend('setApplicationIconSource', data));

export const inviteClient = createServerFn({ method: 'POST' })
  .validator(inputOf('inviteClient'))
  .handler(({ data }) => callBackend('inviteClient', data));

// POST keeps the token out of server-function URLs.
export const getInvitation = createServerFn({ method: 'POST' })
  .validator(inputOf('getInvitation'))
  .handler(({ data }) => callBackend('getInvitation', data));

export const acceptInvitation = createServerFn({ method: 'POST' })
  .validator(inputOf('acceptInvitation'))
  .handler(({ data }) => callBackend('acceptInvitation', data));

export const listApplicationAccess = createServerFn({ method: 'GET' })
  .validator(inputOf('listApplicationAccess'))
  .handler(({ data }) => callBackend('listApplicationAccess', data));

export const revokeApplicationAccess = createServerFn({ method: 'POST' })
  .validator(inputOf('revokeApplicationAccess'))
  .handler(({ data }) => callBackend('revokeApplicationAccess', data));
