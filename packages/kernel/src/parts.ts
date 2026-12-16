import { z } from 'zod';
import type { PageFrame } from './pages';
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
/** Parts an owner can add. Content arrives with its own editor. */
export const addablePartKind = z.enum([
  'web',
  'mobile',
  'extension',
  'backend',
]);
/**
 * A part's ID. Parts made when a project starts, and those migration 0015
 * made, have 32 hex digits instead of a UUID.
 */
export const partId = z.union([z.uuid(), z.string().regex(/^[0-9a-f]{32}$/)]);
export const partName = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .max(60, 'Use 60 characters or fewer.');
/** What a project is created to build first. Everything can be added later. */
export const startingPoint = z.enum([
  'website',
  'web-app-with-backend',
  'mobile-app',
  'backend',
  'blank',
]);

export type PartKind = z.infer<typeof partKind>;
export type AppPartKind = (typeof appPartKinds)[number];
export type AddablePartKind = z.infer<typeof addablePartKind>;
export type TargetPlatform = z.infer<typeof targetPlatform>;
export type StartingPoint = z.infer<typeof startingPoint>;
type ProjectType = z.infer<typeof projectType>;

export const partNames = {
  web: 'Web app',
  mobile: 'Mobile app',
  extension: 'Extension',
  backend: 'Backend',
  content: 'Content',
} as const satisfies Record<PartKind, string>;

/** The frame an app's new pages start in. */
export const appFrames = {
  web: 'desktop',
  mobile: 'phone',
  extension: 'phone',
} as const satisfies Record<AppPartKind, PageFrame>;

/**
 * The stored project type for a starting point, until the column is dropped.
 * The starter trigger reads it to create the first parts: every project gets
 * a Web app, archived when it starts without one. A Mobile app start also gets
 * its Mobile app from the project service.
 */
export const startingPointTypes = {
  website: 'static-site',
  'web-app-with-backend': 'application',
  'mobile-app': 'api',
  backend: 'api',
  blank: 'static-site',
} as const satisfies Record<StartingPoint, ProjectType>;

export function isAppPart(kind: PartKind): kind is AppPartKind {
  return kind === 'web' || kind === 'mobile' || kind === 'extension';
}
