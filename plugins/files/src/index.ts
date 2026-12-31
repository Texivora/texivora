import * as actionRowUi from '@texivora/action-row-ui-plugin';
import { iconName } from '@texivora/base-ui-plugin';
import type { chosenFrom } from '@texivora/core-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { file, view } from '@texivora/plugin-sdk';
import * as settingsUi from '@texivora/settings-ui-plugin';
import { contentProps, sidebar } from '@texivora/sidebar-plugin';
import { SidebarItem, SidebarNote } from '@texivora/sidebar-ui-plugin';
import { tabLink } from '@texivora/tab-link-plugin';
import { screenProps, tabs } from '@texivora/tabs-plugin';
import { z } from 'zod';

/** What a file is called, which is also the end of its address. */
export const fileName = z
  .string()
  .trim()
  .max(100, 'Use up to 100 characters.')
  .regex(
    /^[\p{L}\p{N}][\p{L}\p{N} _()-]*(?:(?:\.[\p{L}\p{N} _()-]+)*\.[a-z\d]{1,10})?$/iu,
    'Use letters, digits, spaces and dashes, and an ending such as .pdf.',
  )
  .meta({ title: 'Name' });

const fileId = z
  .string()
  .min(1)
  .meta({
    title: 'File',
    chosenFrom: {
      query: 'list',
      value: 'id',
      label: 'name',
    } satisfies z.infer<typeof chosenFrom>,
  });

/** How many versions of a file come at once. */
export const versionsAtOnce = 100;
/** How many removed files come at once. */
export const removedAtOnce = 100;

/** The most that agents write or read at once. */
export const maximumText = 90_000;

export const projectFile = z.strictObject({
  id: z.string(),
  name: z.string(),
  /** From its name, such as `application/pdf`. */
  contentType: z.string(),
  /** How many bytes it has. */
  size: z.number().int().nonnegative(),
  /** What is in it now. It changes whenever something new is saved. */
  content: z.string(),
  /** Whether everybody can open it at the address of the project's sites. */
  isPublic: z.boolean(),
  changedAt: z.number().int(),
});
export type ProjectFile = z.infer<typeof projectFile>;

export const removedFile = projectFile.extend({ removedAt: z.number().int() });
export type RemovedFile = z.infer<typeof removedFile>;

export const fileVersion = projectFile
  .pick({ size: true, content: true })
  .extend({ id: z.string(), savedAt: z.number().int() });
export type FileVersion = z.infer<typeof fileVersion>;

/** What each plugin that opens or uses a file gets about it. */
const givenFile = {
  projectId: z.string(),
  file: projectFile.pick({
    id: true,
    name: true,
    contentType: true,
    content: true,
  }),
  /**
   * What is in it. Its type is always unknown, so that a browser never runs
   * it. Give it one only for what can't run anything.
   */
  load: z.custom<() => Promise<Blob>>((value) => typeof value === 'function'),
  /**
   * Saves something new as the next version, at the same address. It is not
   * there for an older version, or for someone who can't change files.
   */
  save: z
    .custom<(content: Blob) => Promise<void>>(
      (value) => typeof value === 'function',
    )
    .optional(),
};

/** What a plugin that shows a file gets. */
export const openFile = {
  ...givenFile,
  /** Says whether someone changed something that is not saved yet. */
  onEdited: z.custom<(isEdited: boolean) => void>(
    (value) => typeof value === 'function',
  ),
};
export type OpenFileProps = z.infer<z.ZodObject<typeof openFile>>;

/** What a plugin beside the name of an open file gets. */
export const fileTool = {
  ...givenFile,
  /**
   * Whether someone changed something that is not saved yet, which `load`
   * doesn't have and opening another file loses.
   */
  isEdited: z.boolean(),
  /** Opens another file, such as one that it made, by its ID. */
  onOpen: z.custom<(id: string) => void>(
    (value) => typeof value === 'function',
  ),
};
export type FileToolProps = z.infer<z.ZodObject<typeof fileTool>>;

/**
 * Where TanStack Query keeps what is known about the files of a project. A
 * plugin that changes files invalidates it.
 */
export function filesKey(projectId: string) {
  return ['files', projectId];
}

/** Such as `application/pdf`, or `text/*` for all of a kind. */
const contentTypes = z
  .array(z.string().regex(/^[a-z]+\/(?:\*|[a-z\d][a-z\d.+-]*)$/))
  .min(1);

/** The files of a project, of any type, with every version of each. */
export const files = defineFeaturePlugin({
  name: 'Files',
  about: {
    description:
      'Keeps files of any type with a project, with their older versions, and puts the ones you choose on its sites.',
  },
  uses: {
    sidebar,
    sidebarItem: SidebarItem,
    sidebarNote: SidebarNote,
    tabLink,
    tabs,
    ...actionRowUi,
    ...settingsUi,
  },
  queries: {
    list: { label: 'See files', output: z.array(projectFile) },
    read: {
      label: 'Read files',
      input: z.strictObject({ id: fileId }),
      output: projectFile.extend({
        /** Left out for one that is not text, or that is too long. */
        text: z.string().optional(),
      }),
    },
    versions: {
      label: 'See older versions of files',
      input: z.strictObject({
        id: fileId,
        version: z
          .string()
          .min(1)
          .optional()
          .meta({ title: 'Version', description: 'Only this one.' }),
        after: fileVersion.pick({ id: true, savedAt: true }).optional().meta({
          title: 'After',
          description: 'The last one of the page before, for older ones.',
        }),
      }),
      /** Newest first, up to `versionsAtOnce` of them. */
      output: z.array(fileVersion),
    },
    removed: {
      label: 'See removed files',
      input: z.strictObject({
        after: removedFile.pick({ id: true, removedAt: true }).optional().meta({
          title: 'After',
          description: 'The last one of the page before, for older ones.',
        }),
      }),
      /** Those removed last first, up to `removedAtOnce` of them. */
      output: z.array(removedFile),
    },
  },
  actions: {
    upload: {
      label: 'Upload files',
      input: z.strictObject({ name: fileName, content: file() }),
      output: projectFile,
    },
    replace: {
      label: 'Replace files',
      input: z.strictObject({ id: fileId, content: file() }),
    },
    write: {
      label: 'Write text files',
      input: z.strictObject({
        name: fileName.meta({
          title: 'Name',
          description:
            'A file with this name gets a new version. Without one, it is made.',
        }),
        text: z.string().min(1).max(maximumText).meta({ title: 'Text' }),
      }),
      output: projectFile,
    },
    rename: {
      label: 'Rename files',
      input: z.strictObject({ id: fileId, name: fileName }),
    },
    setPublic: {
      label: 'Put files on the site',
      input: z.strictObject({
        id: fileId,
        isPublic: z.boolean().meta({ title: 'Everybody can open it' }),
      }),
    },
    restore: {
      label: 'Go back to older versions of files',
      input: z.strictObject({
        id: fileId,
        version: z.string().min(1).meta({ title: 'Version' }),
      }),
    },
    remove: {
      label: 'Remove files',
      input: z.strictObject({ id: fileId }),
    },
    recover: {
      label: 'Recover removed files',
      input: z.strictObject({ id: fileId }),
    },
  },
  placeholders: {
    /**
     * What shows a file in Studio, and maybe changes it. Several can take the
     * same type. The first one opens, and people can choose another.
     */
    openers: {
      label: 'Ways to open a file',
      accepts: z.strictObject({
        title: z.string().trim().min(1).max(30),
        icon: iconName,
        contentTypes,
        view: view(openFile),
        /**
         * Drawn unseen once someone is about to open such a file. It can load
         * what `view` needs, so that the file opens at once.
         */
        ready: view(openFile).optional(),
      }),
    },
    /** Beside the name of an open file, such as a button that makes another. */
    tools: {
      label: 'More to do with a file',
      accepts: z.strictObject({ contentTypes, view: view(fileTool) }),
    },
  },
  components: {
    screen: { props: screenProps },
    loading: { props: { projectId: z.string() } },
    /** The files in the sidebar of someone who only changes content. */
    links: { props: contentProps },
  },
  contributes: ({ sidebar, sidebarItem, tabLink, tabs }, own) => [
    tabs.screens.add({
      key: 'files',
      needs: own.list,
      title: 'Files',
      summary: 'Documents and other files',
      icon: 'file',
      view: own.screen,
      loading: own.loading,
    }),
    sidebar.project.add({
      key: 'files',
      needs: own.list,
      label: 'Files',
      view: tabLink.link.with({
        opens: 'files',
        item: sidebarItem.with({ label: 'Files', icon: 'file' }),
      }),
    }),
    sidebar.content.add({
      key: 'files',
      needs: own.list,
      label: 'Files',
      view: own.links,
    }),
  ],
});
