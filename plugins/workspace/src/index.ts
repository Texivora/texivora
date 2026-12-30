import { iconName } from '@texivora/base-ui-plugin';
import { definePlugin } from '@texivora/define-plugin';
import { view } from '@texivora/plugin-sdk';
import type { ReactNode } from 'react';
import { z } from 'zod';

const workspaceId = z.string().min(1);
const role = z.string().min(1);
const projectId = z.strictObject({ id: z.string().min(1) });
const project = projectId.extend({ name: z.string().min(1) });

type ImagePicker = (options: {
  /** The button that opens it. */
  children: ReactNode;
  onPick: (assetId: string) => void;
}) => ReactNode;

/** The project's library of images, for a component that uses some. */
export const projectImages = {
  /** Where an image is, by its ID. */
  imageUrl: z.custom<(assetId: string) => string>(
    (value) => typeof value === 'function',
  ),
  /** Draws a button that chooses an image. */
  imagePicker: z.custom<ImagePicker>((value) => typeof value === 'function'),
};
export type ProjectImages = z.infer<z.ZodObject<typeof projectImages>>;

/** What a screen of a site gets. */
export const siteScreenProps = {
  projectId: z.string(),
  appId: z.string(),
  /** What the project says about itself. */
  siteName: z.string(),
  siteDescription: z.string(),
  /** Where the site is, once it was published. */
  address: z.string().nullable(),
  /** The page that the site opens with, unless it can't be read. */
  home: z
    .strictObject({
      name: z.string(),
      /** What the plugin keeps about it, as it was last saved. */
      values: z.record(z.string(), z.unknown()),
    })
    .optional(),
  ...projectImages,
};
export type SiteScreenProps = z.infer<z.ZodObject<typeof siteScreenProps>>;

/**
 * Projects, the people in them and their sites. Each of these is something
 * that a person can or can't do. The core runs them itself until the screens
 * for them are plugins too.
 */
export const workspace = definePlugin({
  type: 'feature',
  name: 'Workspace',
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
    /**
     * A screen of a site, such as its releases, which are the core's. With
     * `needs`, only people who can do that get it.
     */
    siteScreens: {
      label: 'Screens of a site',
      accepts: z.strictObject({
        title: z.string().trim().min(1).max(30),
        /** What it is for, in a few words. */
        summary: z.string().trim().min(1).max(60),
        icon: iconName,
        view: view(siteScreenProps),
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
