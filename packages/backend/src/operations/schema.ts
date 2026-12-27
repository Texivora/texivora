import { z } from 'zod';
import { InvalidOperatorError } from '../errors';
import { registerOperations } from './register';

export const operations = [
  ...registerOperations('sample_job', 'create', 'control'),
  ...registerOperations('notifications', 'list'),
  ...registerOperations('pages', 'list', 'targets'),
  ...registerOperations(
    'page',
    'read',
    'create',
    'save',
    'delete',
    'photograph',
  ),
  ...registerOperations('projects', 'list'),
  ...registerOperations(
    'project',
    'create',
    'publish',
    'unpublish',
    'auto_publish',
    'canvas_view',
    'link_target',
  ),
  ...registerOperations('part', 'add', 'copy', 'archive', 'restore', 'rename'),
  ...registerOperations('project_theme', 'read', 'save', 'read_website'),
  ...registerOperations(
    'theme_draft',
    'check',
    'propose',
    'prompt',
    'latest',
    'read',
  ),
  ...registerOperations('app_drafts', 'list'),
  ...registerOperations(
    'app_draft',
    'start',
    'add_page',
    'change_page',
    'remove_page',
    'read_page',
    'add_component',
    'change_component',
    'remove_component',
    'read_components',
    'photograph_page',
    'preview',
    'accept',
    'discard',
  ),
  ...registerOperations('project_plugins', 'list'),
  ...registerOperations('project_icons', 'list', 'read'),
  ...registerOperations('project_plugin', 'install', 'remove', 'dismiss'),
  ...registerOperations('project_variables', 'read', 'save'),
  ...registerOperations('project_components', 'read', 'save'),
  ...registerOperations('collections', 'list', 'activity'),
  ...registerOperations(
    'collection',
    'read',
    'create',
    'save',
    'delete',
    'preview',
    'erase_field',
  ),
  ...registerOperations(
    'collection_items',
    'list',
    'reorder',
    'delete',
    'sample',
    'copy',
  ),
  ...registerOperations(
    'collection_item',
    'read',
    'create',
    'save',
    'publish',
    'unpublish',
    'delete',
  ),
  ...registerOperations('query', 'preview'),
  ...registerOperations('project_assets', 'list'),
  ...registerOperations('project_asset', 'read', 'upload', 'delete'),
  ...registerOperations('project_releases', 'list', 'using_field'),
  ...registerOperations(
    'project_release',
    'export',
    'restore',
    'read',
    'image',
  ),
  ...registerOperations('site_domains', 'list'),
  ...registerOperations('site_domain', 'add', 'check', 'remove'),
  ...registerOperations('appearance', 'read', 'save'),
  ...registerOperations('session', 'read'),
  ...registerOperations('auth', 'request'),
  ...registerOperations('agents', 'list'),
  ...registerOperations('agent', 'request', 'read', 'disconnect'),
  ...registerOperations('workspaces', 'list'),
  ...registerOperations(
    'workspace',
    'save',
    'delete',
    'canvas_view',
    'link_target',
  ),
  ...registerOperations('applications', 'list'),
  ...registerOperations('application', 'save'),
  ...registerOperations('plugin', 'install'),
  ...registerOperations('notes', 'list', 'create', 'update'),
  ...registerOperations('invitation', 'read', 'create', 'accept'),
  ...registerOperations('application_access', 'list', 'revoke', 'role'),
  ...registerOperations('workspace_image', 'read', 'upload', 'remove'),
  ...registerOperations(
    'application_icon',
    'read',
    'refresh',
    'upload',
    'remove',
    'select',
  ),
  ...registerOperations('feedback_access', 'read'),
  ...registerOperations('feedback', 'create', 'cleanup'),
  ...registerOperations('feedback_file', 'read'),
] as const;

export const operationSchema = z.enum(operations);
export type Operation = z.infer<typeof operationSchema>;

/** Returns the operation, or throws if it is not registered. */
export function parseOperation<O extends Operation>(operation: O) {
  if (!operationSchema.safeParse(operation).success) {
    throw new InvalidOperatorError({ operator: operation });
  }

  return operation;
}
