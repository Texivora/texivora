import './clear-git-environment.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { deployApps } from './deploy-apps.mjs';
import { mergeRelease, resume } from './merge-release.mjs';

function git(...args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function commit(file) {
  writeFileSync(file, file);
  git('add', '.');
  git('commit', '-qm', `Add ${file}`);

  return git('rev-parse', 'HEAD');
}

/** Runs in a clone whose origin has a version PR on top of the tested commit. */
async function inRelease(run) {
  const before = process.cwd();
  const directory = mkdtempSync(join(tmpdir(), 'texivora-flow-'));

  try {
    git('init', '-q', '--bare', join(directory, 'origin'));
    git('clone', '-q', join(directory, 'origin'), join(directory, 'clone'));
    process.chdir(join(directory, 'clone'));
    git('config', 'user.name', 'CI test');
    git('config', 'user.email', 'ci@example.test');
    git('config', 'core.hooksPath', '.none');
    git('switch', '-qc', 'main');
    const tested = commit('feature');
    git('push', '-q', 'origin', 'main');
    git('switch', '-qc', 'changeset-release/main');
    const version = commit('version');
    git('push', '-q', 'origin', 'changeset-release/main');
    git('switch', '-q', 'main');
    await run({
      tested,
      version,
      readMain: () =>
        git('ls-remote', 'origin', 'refs/heads/main').split('\t')[0],
    });
  } finally {
    process.chdir(before);
    rmSync(directory, { recursive: true, force: true });
  }
}

test('a version PR is merged onto the tested commit, which a rerun goes on from', () =>
  inRelease(async ({ tested, version, readMain }) => {
    assert.equal(resume(tested), 'current');
    // Changesets leaves the first changelog of a project untracked.
    writeFileSync('version', 'version');
    assert.equal(await mergeRelease('7', tested, () => true), 'merged');
    const merged = git('rev-parse', 'HEAD');
    assert.equal(readMain(), merged);
    assert.deepEqual(git('rev-parse', 'HEAD^@').split('\n'), [tested, version]);

    git('checkout', '-q', tested);
    assert.equal(
      resume(tested, () => true),
      'released',
    );
    assert.equal(git('rev-parse', 'HEAD'), merged);
  }));

test('a version PR that changes more waits for its own checks', () =>
  inRelease(async ({ tested, readMain }) => {
    writeFileSync('version', 'version');
    assert.equal(await mergeRelease('7', tested, () => false), 'untested');
    assert.equal(git('status', '--porcelain'), '');
    assert.equal(readMain(), tested);
    assert.equal(git('rev-parse', 'HEAD'), tested);
  }));

test('nothing is released on top of a commit that was not tested', () =>
  inRelease(async ({ tested, readMain }) => {
    const newer = commit('newer');
    git('push', '-q', 'origin', 'main');

    assert.equal(await mergeRelease('7', tested, () => true), 'superseded');
    assert.equal(readMain(), newer);
    assert.equal(
      resume(tested, () => false),
      'superseded',
    );
  }));

test('what Studio needs is deployed first, and an app that fails is not recorded', async () => {
  const calls = [];
  const isDeployed = await deployApps(
    ['studio', 'latex', 'sites', 'website'],
    async (_, args) => {
      calls.push(args.join(' '));

      return { ok: args.join(' ') !== 'scripts/smoke.mjs sites', text: '' };
    },
  );

  assert.equal(isDeployed, false);
  assert.deepEqual(calls.slice(3, 8), [
    'push --force origin refs/tags/deployed/latex',
    'scripts/deploy.mjs studio',
    'scripts/smoke.mjs studio',
    'tag --force deployed/studio',
    'push --force origin refs/tags/deployed/studio',
  ]);
  assert.ok(calls.includes('push --force origin refs/tags/deployed/website'));
  assert.ok(!calls.includes('tag --force deployed/sites'));
});
