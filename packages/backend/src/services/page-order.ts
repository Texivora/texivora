import { projectPages } from '@texivora/database/schema';
import { asc, sql } from 'drizzle-orm';

/** Sorts ordinary pages, 0, before Not found and Error pages, 1. */
export const pageOrder = sql`coalesce(substr(${projectPages.slug}, 1, 1) = '_', 0)`;

/** An app's pages as listed: in the order they were made, then its role pages. */
export const listedPageOrder = [
  pageOrder,
  asc(projectPages.createdAt),
  asc(projectPages.id),
];
