import { z } from 'zod';

const environmentSchema = z
  .object({
    DATABASE_URL: z
      .url()
      .refine((value) => /^postgres(?:ql)?:\/\//.test(value)),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    EMAIL_DELIVERY: z.enum(['disabled', 'mailpit', 'cloudflare']).optional(),
    MAILPIT_URL: z
      .url()
      .refine((value) =>
        /^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(value),
      )
      .optional(),
    EMAIL_FROM: z.email().optional(),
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
    if (config.EMAIL_DELIVERY === 'mailpit' && !config.MAILPIT_URL) {
      context.addIssue({
        code: 'custom',
        path: ['MAILPIT_URL'],
        message: 'Local inbox URL required.',
      });
    }

    if (config.EMAIL_DELIVERY === 'cloudflare') {
      for (const key of ['EMAIL_FROM', 'EMAIL'] as const) {
        if (!config[key]) {
          context.addIssue({
            code: 'custom',
            path: [key],
            message: 'Production email configuration required.',
          });
        }
      }
    }
  })
  .transform((config) => ({
    ...config,
    EMAIL_DELIVERY:
      config.EMAIL_DELIVERY ?? (config.MAILPIT_URL ? 'mailpit' : 'disabled'),
  }));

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
