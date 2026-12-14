import { z } from 'zod';

/**
 * A theme token's stable ID. Pages refer to tokens by ID, so renaming a
 * token never rewrites a page. IDs are also safe in CSS custom property
 * names.
 */
export const tokenId = z.string().regex(/^tok_[a-zA-Z0-9_-]{1,40}$/);

/** A value taken from the project theme instead of written on the element. */
export const tokenRef = z.object({ token: tokenId }).strict();

export type TokenRef = z.infer<typeof tokenRef>;

export function isTokenRef(value: unknown): value is TokenRef {
  return typeof value === 'object' && value !== null && 'token' in value;
}
