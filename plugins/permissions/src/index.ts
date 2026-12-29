import { z } from 'zod';

/** What a role can do before its rules: everything there is, or nothing. */
export const roleStart = z.enum(['everything', 'nothing']);
export type RoleStart = z.infer<typeof roleStart>;

/** What someone decides about a role, for the actions that roles can have. */
export function roleInput<Action extends string>(action: z.ZodType<Action>) {
  return z.strictObject({
    name: z.string().trim().min(1).max(60),
    startsWith: roleStart,
    /** The exceptions to what it starts with, at most one for each action. */
    rules: z
      .array(z.strictObject({ action, allows: z.boolean() }))
      .max(200)
      .refine(
        (rules) =>
          new Set(rules.map((rule) => rule.action)).size === rules.length,
        'An action has more than one rule.',
      ),
  });
}

type Role = {
  startsWith: RoleStart;
  rules: readonly { action: string; allows: boolean }[];
};

/** Which of the `offered` actions a role can do. */
export function allowedActions<Action extends string>(
  { startsWith, rules }: Role,
  offered: readonly Action[],
) {
  const decided = new Map(rules.map(({ action, allows }) => [action, allows]));

  return offered.filter(
    (action) => decided.get(action) ?? startsWith === 'everything',
  );
}
