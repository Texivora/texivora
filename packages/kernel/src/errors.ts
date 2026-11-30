import { createError } from '@jfdevelops/create-error';

import { z } from 'zod';

const createPlatformError = createError({
  definition: z.object({ code: z.string(), status: z.number() }),
  data: { property: 'details', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({ code: definition.code, status: definition.status }),
});

export const PlatformError = createPlatformError.Error;

export class AccessDeniedError extends createPlatformError({ code: 'access_denied', status: 403 })
  .defineContext(z.undefined())
  .implement(() => 'You do not have access to this resource.') {}

export class AuthenticationRequiredError extends createPlatformError({ code: 'authentication_required', status: 401 })
  .defineContext(z.undefined())
  .implement(() => 'Sign in to continue.') {}
