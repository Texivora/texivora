import { readFileSync } from 'node:fs';

export function commitTasks(formatting, command = 'pnpm check:commit') {
  return { ...formatting, '*': () => command };
}

const manifest = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);
export default commitTasks(manifest['lint-staged']);
