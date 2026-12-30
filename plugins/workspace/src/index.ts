import { definePlugin, view } from '@texivora/plugin-sdk';
import { z } from 'zod';

const workspaceId = z.string().min(1);
const role = z.string().min(1);
const projectId = z.strictObject({ id: z.string().min(1) });
const project = projectId.extend({ name: z.string().min(1) });

/**
 * Projects, the people in them and their sites. Each of these is something
 * that a person can or can't do. The core runs them itself until the screens
 * for them are plugins too.
 */
export const workspace = definePlugin({
  type: 'feature',
  name: 'Workspace',
  author: 'Texivora',
  queries: {
    viewProject: {
      label: 'Open the project',
      input: projectId,
      output: project,
    },
  },
  actions: {
    /** Also its apps, and the plugins of its workspace. */
    manageProject: { label: 'Change the project’s settings' },
    /** Also which role each person gets. */
    shareProject: { label: 'Invite people' },
    installPlugins: { label: 'Install plugins' },
    publishSite: { label: 'Publish the site' },
    /** Its address in Texivora, and its own domains. */
    setSiteAddress: { label: 'Choose the site’s address' },
    editRedirects: { label: 'Change redirects' },
  },
  placeholders: {
    /** A section in the settings of a workspace, which only its owner sees. */
    settings: {
      label: 'Settings of a workspace',
      accepts: z.strictObject({
        title: z.string().trim().min(1).max(60),
        description: z.string().trim().min(1).max(300),
        view: view({ workspaceId }),
      }),
    },
    /** How to show and choose the role of someone in a project. */
    roles: {
      label: 'Roles that people can have',
      accepts: z.strictObject({
        choice: view({
          workspaceId,
          label: z.string(),
          role: role.optional(),
          isDisabled: z.boolean(),
          onChange: z.custom<(role: string) => void>(
            (value) => typeof value === 'function',
          ),
        }),
        name: view({ workspaceId, role }),
        /** What it lets someone do, in a sentence. */
        summary: view({ workspaceId, role }),
      }),
    },
  },
});
