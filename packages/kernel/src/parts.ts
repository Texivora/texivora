import { z } from 'zod';
import type { projectType } from './validation';

/** What a project contains. App parts have their own pages and targets. */
export const partKind = z.enum([
  'web',
  'mobile',
  'extension',
  'backend',
  'content',
]);
/** A platform an app part ships to. */
export const targetPlatform = z.enum([
  'site',
  'pwa',
  'ios',
  'android',
  'chrome',
  'firefox',
]);
/** Part kinds that have pages. */
export const appPartKinds = ['web', 'mobile', 'extension'] as const;

export type PartKind = z.infer<typeof partKind>;
export type TargetPlatform = z.infer<typeof targetPlatform>;
type ProjectType = z.infer<typeof projectType>;

/**
 * The parts a project type implies, until types give way to starting points.
 * Every project keeps a Web app, because every project has a Home page; CMS
 * and API projects keep it archived, so their pages stay stored but closed.
 */
export function typeParts(type: ProjectType) {
  return {
    web: type === 'application' || type === 'static-site',
    backend: type === 'application' || type === 'api',
    content: type === 'cms',
  } satisfies Record<'web' | 'backend' | 'content', boolean>;
}
