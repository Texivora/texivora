import type { Rule } from './index';

/** Whether two rules are about the same, whatever parts of it they name. */
export function isSameRule(
  one: Omit<Rule, 'parts'>,
  other: Omit<Rule, 'parts'>,
) {
  return (
    one.role === other.role &&
    one.action === other.action &&
    one.target.join('/') === other.target.join('/')
  );
}
