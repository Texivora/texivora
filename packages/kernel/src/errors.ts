import { createError } from '@jfdevelops/create-error';
import { z } from 'zod';

const createPlatformError = createError({
  definition: z.object({ code: z.string(), status: z.number() }),
  data: { property: 'details', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({
    code: definition.code,
    status: definition.status,
  }),
});

export const PlatformError = createPlatformError.Error;

export class RevisionConflictError extends createPlatformError({
  code: 'revision_conflict',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(() => 'This page changed. Reload it before saving again.') {}

export class PayloadTooLargeError extends createPlatformError({
  code: 'payload_too_large',
  status: 413,
})
  .defineContext(z.undefined())
  .implement(() => 'The request payload exceeds the allowed size.') {}

/** A page action points at a page that is deleted or not in this project. */
export class InvalidPageLinkError extends createPlatformError({
  code: 'invalid_page_link',
  status: 422,
})
  .defineContext(z.undefined())
  .implement(
    () =>
      'A link goes to a page that no longer exists. Change or remove it, then save.',
  ) {}

/** Another project already publishes at the requested subdomain. */
export class SiteSlugTakenError extends createPlatformError({
  code: 'site_slug_taken',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(() => 'That site address is already taken. Choose another one.') {}

/** Another page of the same project already uses the requested URL slug. */
export class PageSlugTakenError extends createPlatformError({
  code: 'page_slug_taken',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(
    () => 'Another page already uses that URL. Choose a different one.',
  ) {}

export class AccessDeniedError extends createPlatformError({
  code: 'access_denied',
  status: 403,
})
  .defineContext(z.undefined())
  .implement(() => 'You do not have access to this resource.') {}

export class AuthenticationRequiredError extends createPlatformError({
  code: 'authentication_required',
  status: 401,
})
  .defineContext(z.undefined())
  .implement(() => 'Sign in to continue.') {}
