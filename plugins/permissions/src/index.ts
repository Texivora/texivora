import {
  actionName,
  checkedPerson,
  core,
  limit,
  projectAccess,
  roleId,
} from '@texivora/core-plugin';
import { editor } from '@texivora/editor-plugin';
import { definePlugin } from '@texivora/plugin-sdk';
import { workspace } from '@texivora/workspace-plugin';
import { z } from 'zod';

/** What a role is called and can do, as someone writes it. */
export const roleDraft = z.strictObject({
  name: z.string().trim().min(1, 'Give the role a name.').max(60),
  /** It also decides about what people can do later. */
  startsWith: projectAccess.shape.startsWith,
  except: z
    .array(actionName)
    .max(500)
    .refine((names) => new Set(names).size === names.length),
});

export const role = roleDraft.extend({
  id: roleId,
  /** One that every workspace has, which can't be changed. */
  isDefault: z.boolean(),
});
export type Role = z.infer<typeof role>;

/** What nobody with this role can do to one thing. */
export const rule = limit.extend({
  /** Without one, it is about everyone but the owner. */
  role: roleId.nullable(),
});
export type Rule = z.infer<typeof rule>;

const elementProps = {
  projectId: z.string(),
  target: z.array(z.string()),
  action: actionName,
};
const workspaceProps = { workspaceId: z.string() };
const roleProps = { ...workspaceProps, role: roleId };

/** Decides what people can do: with their roles, and with rules about one thing. */
export const permissions = definePlugin({
  type: 'feature',
  name: 'Permissions',
  author: 'Texivora',
  about: {
    description:
      'Gives people roles, and lets the owner of a workspace make more of them and lock elements.',
  },
  uses: { core, workspace, editor },
  queries: {
    roles: { label: 'See roles', output: z.array(role) },
    /** Those of the project that it runs for. */
    rules: { label: 'See what is locked', output: z.array(rule) },
    access: {
      label: 'See what someone can do',
      input: checkedPerson,
      output: z.array(projectAccess),
      internal: true,
    },
  },
  actions: {
    /** Without an `id` it makes a new one. */
    saveRole: {
      label: 'Make and change roles',
      input: roleDraft.extend({ id: roleId.optional() }),
    },
    /** Whoever has it can do nothing until they get another one. */
    deleteRole: {
      label: 'Delete roles',
      input: z.strictObject({ id: roleId }),
    },
    /** In place of the one about the same, if there is one. */
    saveRule: { label: 'Lock things', input: rule },
    deleteRule: { label: 'Unlock things', input: rule.omit({ parts: true }) },
  },
  components: {
    rolesScreen: { props: workspaceProps },
    roleChoice: {
      props: {
        ...workspaceProps,
        label: z.string(),
        /** Nothing while no role is chosen yet. */
        role: roleId.optional(),
        isDisabled: z.boolean(),
        onChange: z.custom<(role: string) => void>(
          (value) => typeof value === 'function',
        ),
      },
    },
    roleName: { props: roleProps },
    roleSummary: { props: roleProps },
    elementLock: {
      props: {
        ...elementProps,
        parts: z.array(z.strictObject({ name: z.string(), label: z.string() })),
        onBeforeChange: z.custom<() => Promise<void>>(
          (value) => typeof value === 'function',
        ),
      },
    },
    elementMark: { props: elementProps },
  },
  contributes: ({ core, workspace, editor }, own) => [
    core.checkpoint.add({ key: 'roles', decides: own.access }),
    workspace.settings.add({
      key: 'roles',
      title: 'Roles',
      description:
        'What people can do in the projects you share with them. You give each person a role where you share a project.',
      view: own.rolesScreen,
    }),
    workspace.roles.add({
      key: 'roles',
      choice: own.roleChoice,
      name: own.roleName,
      summary: own.roleSummary,
    }),
    editor.elementControls.add({ key: 'lock', view: own.elementLock }),
    editor.layerMarks.add({ key: 'lock', view: own.elementMark }),
  ],
});
