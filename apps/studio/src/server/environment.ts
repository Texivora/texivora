import { z } from 'zod';

const environmentSchema = z.object({
  DATABASE_URL: z.url().refine((value) => /^postgres(?:ql)?:\/\//.test(value)),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  MAILPIT_URL: z.url().refine((value) => /^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(value)),
});

export function parseEnvironment(input: unknown) {
  const result = environmentSchema.safeParse(input);

  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];

    throw new Error(`Invalid server configuration: ${names.join(', ')}. Check your local environment file.`);
  }

  return result.data;
}
