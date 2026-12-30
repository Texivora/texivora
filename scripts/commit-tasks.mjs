import { readFileSync } from 'node:fs';

/** Gives changed plugins their next version, in the same commit. */
const releaseTasks = {
  'plugins/*/src/**': () => [
    'pnpm plugins:release',
    'git add plugins/*/releases.json',
  ],
};

export function commitTasks(formatting, command = 'pnpm check:commit') {
  return { ...formatting, '*': () => command };
}

const manifest = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);
export default commitTasks({
  ...manifest['lint-staged'],
  ...releaseTasks,
});
