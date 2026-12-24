import { execFileSync } from 'node:child_process';

// In a linked worktree, Git gives the commit hook an absolute path to the
// commit's own index. Tests that make repositories in temporary folders import
// this first, so those repositories never use it.
const names = execFileSync('git', ['rev-parse', '--local-env-vars'], {
  encoding: 'utf8',
});

for (const name of names.trim().split('\n')) {
  delete process.env[name.trim()];
}
