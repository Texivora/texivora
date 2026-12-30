// Merges the version PR into the commit that CI just passed, in the same run.
//   merge-release.mjs resume          goes on from the merge of an earlier try
//   merge-release.mjs merge <number>  merges the version PR
// Both leave the commit to tag and deploy checked out, if there is one.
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

/**
 * Changesets leaves its versions here, with the first changelog of a project
 * untracked, and what is here decides which versions get a tag.
 */
function checkOut(commit) {
  git('checkout', '--force', '--detach', commit);
  git('clean', '--force', '-d');
}

function readRemote(name) {
  git('fetch', '--no-tags', 'origin', `refs/heads/${name}`);

  return git('rev-parse', 'FETCH_HEAD');
}

/**
 * How far the release of the tested commit is: `current` when it can start, or
 * `released` when an earlier try merged it, which this one goes on from. Once
 * `main` moved on it is `superseded`, and the run for the newer commit releases
 * and deploys everything, so an old run never takes an app back.
 */
export function resume(tested, isMetadata = addsOnlyMetadata) {
  const main = readRemote('main');

  if (main === tested) {
    return 'current';
  }

  const [base] = git('rev-parse', `${main}^@`).split('\n');

  if (base === tested && isMetadata(tested, main)) {
    checkOut(main);

    return 'released';
  }

  return 'superseded';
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

  if (!isMetadata(tested, head)) {
    checkOut(tested);

    return 'untested';
  }

  // `head` only adds to `tested`, so the merge has exactly its files.
  const merged = git(
    '-c',
    'user.name=github-actions[bot]',
    '-c',
    'user.email=41898282+github-actions[bot]@users.noreply.github.com',
    'commit-tree',
    `${head}^{tree}`,
    '-p',
    tested,
    '-p',
    head,
    '-m',
    `Merge pull request #${number} from ${branch}`,
  );

  const isPushed = await retryPush(() => {
    try {
      git('push', 'origin', `${merged}:refs/heads/main`);

      return true;
    } catch (error) {
      if (readRemote('main') !== tested) {
        return false;
      }

      throw error;
    }
  });

  if (!isPushed) {
    return 'superseded';
  }

  checkOut(merged);

  return 'merged';
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const tested = process.env.GITHUB_SHA;
  const output =
    process.argv[2] === 'merge'
      ? `result=${await mergeRelease(process.argv[3], tested)}`
      : `state=${resume(tested)}`;

  console.log(output);
  appendFileSync(process.env.GITHUB_OUTPUT, `${output}\n`);
}
