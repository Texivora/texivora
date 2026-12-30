// Merges the version PR into the commit that CI just passed, in the same run.
//   merge-release.mjs resume          goes on from the merge of an earlier try
//   merge-release.mjs merge <number>  merges the version PR
// Both leave the commit to tag and deploy checked out.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { addsOnlyMetadata } from './affected.mjs';
import { retryPush } from './tag-releases.mjs';

const branch = 'changeset-release/main';

function git(...args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();
}

function readRemote(name) {
  git('fetch', '--no-tags', 'origin', `refs/heads/${name}`);

  return git('rev-parse', 'FETCH_HEAD');
}

/**
 * Whether `main` still is the tested commit, so its versions can be released.
 * Once it moved on, the run for the newer commit does that. A run that is
 * started again after its merge continues from there.
 */
export function resume(tested, isMetadata = addsOnlyMetadata) {
  const main = readRemote('main');

  if (main === tested) {
    return true;
  }

  const [base] = git('rev-parse', `${main}^@`).split('\n');

  if (base === tested && isMetadata(tested, main)) {
    git('checkout', '--force', '--detach', main);
  }

  return false;
}

/**
 * Merges the version PR without a run of its own, because it adds only versions
 * and notes to what was tested. The push is refused if `main` moved on, so
 * nothing untested is ever released.
 */
export async function mergeRelease(
  number,
  tested,
  isMetadata = addsOnlyMetadata,
) {
  const head = readRemote(branch);
  git('checkout', '--force', '--detach', tested);

  if (!isMetadata(tested, head)) {
    return 'untested';
  }

  git(
    '-c',
    'user.name=github-actions[bot]',
    '-c',
    'user.email=41898282+github-actions[bot]@users.noreply.github.com',
    'merge',
    '--no-ff',
    '-m',
    `Merge pull request #${number} from ${branch}`,
    head,
  );

  const isPushed = await retryPush(() => {
    try {
      git('push', 'origin', 'HEAD:refs/heads/main');

      return true;
    } catch (error) {
      if (readRemote('main') !== tested) {
        return false;
      }

      throw error;
    }
  });

  if (!isPushed) {
    git('checkout', '--force', '--detach', tested);
  }

  return isPushed ? 'merged' : 'outdated';
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const tested = process.env.GITHUB_SHA;
  const output =
    process.argv[2] === 'merge'
      ? `result=${await mergeRelease(process.argv[3], tested)}`
      : `current=${resume(tested)}`;

  console.log(output);
  appendFileSync(process.env.GITHUB_OUTPUT, `${output}\n`);
}
