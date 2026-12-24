import './clear-git-environment.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import lintStaged from 'lint-staged';
import { commitTasks } from './commit-tasks.mjs';

for (const failing of [true, false]) {
  test(`validates staged content and restores hidden work after ${failing ? 'failure' : 'success'}`, async () => {
    const directory = mkdtempSync(join(tmpdir(), 'texivora-commit-gate-'));
    const git = (...args) =>
      execFileSync('git', args, { cwd: directory, encoding: 'utf8' });
    const write = (name, text) => writeFileSync(join(directory, name), text);

    try {
      git('init', '-q');
      git('config', 'user.email', 'test@example.test');
      git('config', 'user.name', 'Commit gate test');
      git('config', 'core.autocrlf', 'false');
      const footer = `${'\n'.repeat(20)}original footer\n`;
      write('input.txt', `original\n${footer}`);
      write('unrelated.txt', 'original\n');
      write(
        'format.cjs',
        "const fs = require('node:fs'); fs.writeFileSync('input.txt', fs.readFileSync('input.txt', 'utf8').replace(/^ +| +(?=\\n)/g, ''));",
      );
      write(
        'verify.cjs',
        "const fs = require('node:fs'); if (fs.readFileSync('input.txt', 'utf8').split('\\n')[0] !== 'valid' || fs.readFileSync('unrelated.txt', 'utf8') !== 'original\\n' || fs.existsSync('draft.txt')) process.exit(1);",
      );
      git('add', '.');
      git('-c', 'core.hooksPath=disabled-hooks', 'commit', '-qm', 'fixture');
      const staged = `${failing ? 'broken' : ' valid '}\n${footer}`;
      const unstaged = failing
        ? `valid\n${footer}`
        : ` valid \n${footer.replace('original footer', 'unstaged footer')}`;
      write('input.txt', staged);
      git('add', 'input.txt');
      write('input.txt', unstaged);
      write('unrelated.txt', 'unstaged unrelated\n');
      write('draft.txt', 'untracked work\n');
      const command = JSON.stringify(process.execPath);
      const result = await lintStaged({
        cwd: directory,
        concurrent: false,
        hideAll: true,
        quiet: true,
        config: commitTasks(
          { '*.txt': () => `${command} format.cjs` },
          `${command} verify.cjs`,
        ),
      });
      assert.equal(result, !failing);
      assert.equal(
        git('show', ':input.txt'),
        failing ? staged : `valid\n${footer}`,
      );
      assert.equal(
        readFileSync(join(directory, 'input.txt'), 'utf8'),
        failing ? unstaged : unstaged.replace(' valid ', 'valid'),
      );
      assert.equal(
        readFileSync(join(directory, 'unrelated.txt'), 'utf8'),
        'unstaged unrelated\n',
      );
      assert.equal(
        readFileSync(join(directory, 'draft.txt'), 'utf8'),
        'untracked work\n',
      );
      assert.equal(git('stash', 'list'), '');
    } finally {
      assert.ok(resolve(directory).startsWith(resolve(tmpdir())));
      rmSync(directory, { recursive: true, force: true });
    }
  });
}
