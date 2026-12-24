import { z } from 'zod';

/**
 * Loopback addresses and `.localhost` names, which only ever reach this
 * machine, as with portless's named development addresses.
 */
export function isLocalHostname(hostname: string) {
  return (
    ['localhost', '127.0.0.1', '[::1]'].includes(hostname) ||
    hostname.endsWith('.localhost')
  );
}

function isLocalOrigin(origin: string) {
  return isLocalHostname(new URL(origin).hostname);
}

const environmentSchema = z
  .object({
    AUTH_IP_SOURCE: z.enum(['local', 'cloudflare']).default('local'),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    OPENROUTER_API_KEY: z.string().min(1).optional(),
    // Locally, Wrangler keeps sent email for inspection instead of delivering it.
    EMAIL_DELIVERY: z.enum(['disabled', 'cloudflare']).default('disabled'),
    EMAIL_FROM: z.email().optional(),
    SIGNUP_MODE: z.enum(['open', 'invited']).optional(),
    SIGNUP_OWNER_EMAIL: z.email().optional(),
    // The zone published sites are on, and a token that can change only its
    // custom hostnames. People point their domains at the target. Without all
    // three, sites can't be on their owner's domain.
    CUSTOM_HOSTNAMES_ZONE_ID: z
      .string()
      .regex(/^[\da-f]{32}$/)
      .optional(),
    CUSTOM_HOSTNAMES_API_TOKEN: z.string().min(1).optional(),
    CUSTOM_HOSTNAMES_TARGET: z.hostname().optional(),
    FEEDBACK_GITHUB_REPOSITORY: z
      .string()
      .regex(/^[\w.-]+\/[\w.-]+$/)
      .optional(),
    FEEDBACK_GITHUB_APP_ID: z.string().regex(/^\d+$/).optional(),
    FEEDBACK_GITHUB_INSTALLATION_ID: z.string().regex(/^\d+$/).optional(),
    FEEDBACK_GITHUB_PRIVATE_KEY: z.string().optional(),
    FEEDBACK_GITHUB_WEBHOOK_SECRET: z.string().min(32).optional(),
    EMAIL: z
      .custom<SendEmail>(
        (value) =>
          typeof value === 'object' &&
          value !== null &&
          'send' in value &&
          typeof value.send === 'function',
      )
      .optional(),
  })
  .superRefine((config, context) => {
    if (!URL.canParse(config.BETTER_AUTH_URL)) {
      return;
    }

    const url = new URL(config.BETTER_AUTH_URL);
    const local = isLocalOrigin(config.BETTER_AUTH_URL);

    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== '/' ||
      (!local && url.protocol !== 'https:') ||
      !['http:', 'https:'].includes(url.protocol)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['BETTER_AUTH_URL'],
        message:
          'Use a canonical HTTPS origin, or loopback HTTP for development.',
      });
    }

    if (!local && config.AUTH_IP_SOURCE !== 'cloudflare') {
      context.addIssue({
        code: 'custom',
        path: ['AUTH_IP_SOURCE'],
        message: 'Remote auth requires trusted Cloudflare client addressing.',
      });
    }

    if (config.EMAIL_DELIVERY === 'cloudflare') {
      for (const key of ['EMAIL_FROM', 'EMAIL'] as const) {
        if (!config[key]) {
          context.addIssue({
            code: 'custom',
            path: [key],
            message: 'Cloudflare email configuration required.',
          });
        }
      }
    }
  })
  .transform((config) => {
    const isLocal = isLocalOrigin(config.BETTER_AUTH_URL);

    return {
      ...config,
      isLocal,
      SIGNUP_MODE:
        config.SIGNUP_MODE ??
        (isLocal ? ('open' as const) : ('invited' as const)),
    };
  });

export function parseEnvironment(input: unknown) {
  const result = environmentSchema.safeParse(input);

  if (!result.success) {
    const names = [
      ...new Set(result.error.issues.map((issue) => issue.path.join('.'))),
    ];

    throw new Error(
      `Invalid server configuration: ${names.join(', ')}. Check your local environment file.`,
    );
  }

  return result.data;
}
