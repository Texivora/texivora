import { action, definePlugin, query } from '@texivora/plugin-sdk';
import { z } from 'zod';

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
  offers: {
    viewProject: query({
      label: 'Open the project',
      input: projectId,
      output: project,
    }),
    /** Also its apps, and the plugins of its workspace. */
    manageProject: action({ label: 'Change the project’s settings' }),
    /** Also which role each person gets. */
    shareProject: action({ label: 'Invite people' }),
    installPlugins: action({ label: 'Install plugins' }),
    publishSite: action({ label: 'Publish the site' }),
    /** Its address in Texivora, and its own domains. */
    setSiteAddress: action({ label: 'Choose the site’s address' }),
    editRedirects: action({ label: 'Change redirects' }),
  },
});
