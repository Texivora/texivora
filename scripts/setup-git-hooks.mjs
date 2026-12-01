import { execFileSync } from 'node:child_process';

if (!process.env.CI) {
  try {
    execFileSync('git', ['rev-parse', '--git-dir'], { stdio: 'ignore' });
    execFileSync('git', ['config', '--local', 'core.hooksPath', '.githooks']);
  } catch {
    // Package archives and CI installs need no local Git hooks.
  }
}
