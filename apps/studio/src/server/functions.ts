import { createServerFn } from '@tanstack/react-start';
import { getOperations } from './backend';
import {
  getAppearanceInput,
  getApplicationAccessInput,
  getApplicationInput,
  getInvitationInput,
  getNotesInput,
  getPluginInput,
  getWorkspaceInput,
} from './input';

export const getAppearance = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().appearance.get(),
);
export const saveAppearance = createServerFn({ method: 'POST' })
  .validator(getAppearanceInput('save'))
  .handler(({ data }) => getOperations().appearance.save(data));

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
  .validator(getWorkspaceInput('search'))
  .handler(({ data }) => getOperations().workspaces.search(data));

export const searchApplicationSettings = createServerFn({ method: 'GET' })
  .validator(getApplicationInput('search'))
  .handler(({ data }) => getOperations().applications.search(data));

export const saveWorkspace = createServerFn({ method: 'POST' })
  .validator(getWorkspaceInput('save'))
  .handler(({ data }) => getOperations().workspaces.save(data));

export const deleteWorkspace = createServerFn({ method: 'POST' })
  .validator(getWorkspaceInput('delete'))
  .handler(({ data }) => getOperations().workspaces.delete(data));

export const saveApplication = createServerFn({ method: 'POST' })
  .validator(getApplicationInput('save'))
  .handler(({ data }) => getOperations().applications.save(data));

export const setApplicationIconSource = createServerFn({ method: 'POST' })
  .validator(getApplicationInput('setIconSource'))
  .handler(({ data }) => getOperations().applications.setIconSource(data));

export const setApplicationMonogram = createServerFn({ method: 'POST' })
  .validator(getApplicationInput('setMonogram'))
  .handler(({ data }) => getOperations().applications.setMonogram(data));

export const inviteClient = createServerFn({ method: 'POST' })
  .validator(getInvitationInput('create'))
  .handler(({ data }) => getOperations().invitations.create(data));

// POST keeps the token out of server-function URLs.
export const getInvitation = createServerFn({ method: 'POST' })
  .validator(getInvitationInput('get'))
  .handler(({ data }) => getOperations().invitations.get(data));

export const acceptInvitation = createServerFn({ method: 'POST' })
  .validator(getInvitationInput('accept'))
  .handler(({ data }) => getOperations().invitations.accept(data));

export const listApplicationAccess = createServerFn({ method: 'GET' })
  .validator(getApplicationAccessInput('list'))
  .handler(({ data }) => getOperations().applicationAccess.list(data));

export const revokeApplicationAccess = createServerFn({ method: 'POST' })
  .validator(getApplicationAccessInput('revoke'))
  .handler(({ data }) => getOperations().applicationAccess.revoke(data));

export const listPlugins = createServerFn({ method: 'GET' })
  .validator(getPluginInput('list'))
  .handler(({ data }) => getOperations().plugins.list(data));
export const installPlugin = createServerFn({ method: 'POST' })
  .validator(getPluginInput('install'))
  .handler(({ data }) => getOperations().plugins.install(data));
export const listNotes = createServerFn({ method: 'GET' })
  .validator(getNotesInput('list'))
  .handler(({ data }) => getOperations().notes.list(data));
export const createNote = createServerFn({ method: 'POST' })
  .validator(getNotesInput('create'))
  .handler(({ data }) => getOperations().notes.create(data));
export const updateNote = createServerFn({ method: 'POST' })
  .validator(getNotesInput('update'))
  .handler(({ data }) => getOperations().notes.update(data));
