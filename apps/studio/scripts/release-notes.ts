import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { z } from 'zod';
import {
  compareVersions,
  type ReleaseNote,
  releaseNote,
  releaseNotes,
} from '../src/lib/release-notes';

/** A version's entries in Studio's developer changelog. */
export type ChangelogVersion = { version: string; entries: string[] };
/** Notes for one version, or nothing when it failed or `signal` ended it. */
type Summarize = (
  version: ChangelogVersion,
  signal?: AbortSignal,
) => Promise<string[] | undefined>;

export const fallbackChange = 'Fixes and improvements';
const defaultModel = 'openrouter/free';
const requestTimeout = 60_000;
const modelOutput = z.object({ changes: releaseNote.shape.changes });
const completion = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string() }) }))
    .min(1),
});
const instructions = `You write release notes for people who build apps and websites with Texivora Studio.
You are given the developer changelog entries for one version of Studio.
Reply with JSON: {"changes": ["...", "..."]}, at most 8 short sentences in plain language.
- Describe what people can now do, or what was fixed.
- Leave out routes, URLs, operation names such as part.add, internal package names and changes with no visible effect.
- Never add anything that is not in the entries.
- Wrap names of buttons or settings in backticks only when that helps.`;

/** Studio's changelog as versions, without commit hashes or dependency notes. */
export function readChangelog(markdown: string): ChangelogVersion[] {
  return markdown
    .split(/^## /m)
    .slice(1)
    .flatMap((section) => {
      const [heading = '', ...lines] = section.split(/\r?\n/);
      const version = heading.trim();

      if (!/^\d+\.\d+\.\d+$/.test(version)) {
        return [];
      }

      const entries: string[] = [];
      let skipping = false;

      for (const line of lines) {
        if (line.startsWith('- ')) {
          const text = line.slice(2).replace(/^[0-9a-f]{7,40}: /, '');
          skipping = text.startsWith('Updated dependencies');

          if (!skipping) {
            entries.push(text);
          }
        } else if (/^\s+\S/.test(line) && !skipping && entries.length) {
          entries[entries.length - 1] += ` ${line.trim()}`;
        }
      }

      return [{ version, entries }];
    });
}

/**
 * Versions with changes that have no notes yet: those newer than the newest
 * note, or only the newest version when there are no notes at all.
 */
export function pendingVersions(
  changelog: ChangelogVersion[],
  notes: ReleaseNote[],
) {
  const withChanges = changelog
    .filter((item) => item.entries.length)
    .sort((left, right) => compareVersions(right.version, left.version));
  const latest = notes
    .map((note) => note.version)
    .sort((left, right) => compareVersions(right, left))[0];

  return latest
    ? withChanges.filter((item) => compareVersions(item.version, latest) > 0)
    : withChanges.slice(0, 1);
}

/** Asks an OpenRouter model to rewrite a version's entries for users. */
export function openRouterSummary({
  apiKey,
  model = defaultModel,
  request = fetch,
}: {
  apiKey: string | undefined;
  model?: string | undefined;
  request?: typeof fetch;
}): Summarize {
  return async (version, signal) => {
    if (!apiKey) {
      return undefined;
    }

    try {
      const response = await request(
        'https://openrouter.ai/api/v1/chat/completions',
        {
          method: 'POST',
          signal: AbortSignal.any([
            AbortSignal.timeout(requestTimeout),
            ...(signal ? [signal] : []),
          ]),
          headers: {
            authorization: `Bearer ${apiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: instructions },
              {
                role: 'user',
                content: `Version ${version.version}:\n${version.entries
                  .map((entry) => `- ${entry}`)
                  .join('\n')}`,
              },
            ],
          }),
        },
      );

      if (!response.ok) {
        return undefined;
      }

      const content = completion.parse(await response.json()).choices[0]
        ?.message.content;
      // Some models wrap JSON in a code fence.
      const json = content?.replace(/^```(?:json)?\s*|\s*```$/g, '') ?? '';
      const parsed = modelOutput.safeParse(JSON.parse(json));

      return parsed.success ? parsed.data.changes : undefined;
    } catch {
      return undefined;
    }
  };
}

/** Adds notes for every pending version, newest first. */
export async function updateReleaseNotes({
  changelog,
  notes,
  summarize,
  warn = () => undefined,
}: {
  changelog: string;
  notes: ReleaseNote[];
  summarize: Summarize;
  warn?: (message: string) => void;
}) {
  const added: ReleaseNote[] = [];

  for (const version of pendingVersions(readChangelog(changelog), notes)) {
    const changes = await summarize(version);

    if (!changes) {
      warn(
        `Release notes for Studio ${version.version} could not be generated, so they say "${fallbackChange}". Edit apps/studio/release-notes.json before merging the release pull request.`,
      );
    }

    added.push({
      version: version.version,
      changes: changes ?? [fallbackChange],
    });
  }

  return [...added, ...notes].sort((left, right) =>
    compareVersions(right.version, left.version),
  );
}

/** Tries a failed summary once more, after a wait that outlasts rate limits. */
export function retrySummary(summarize: Summarize, wait = 30_000): Summarize {
  return async (version, signal) => {
    const changes = await summarize(version, signal);

    if (changes) {
      return changes;
    }

    try {
      await setTimeout(wait, undefined, { signal });
    } catch {
      // Out of time.
      return undefined;
    }

    return summarize(version, signal);
  };
}

/**
 * Stops asking after a while, so a model that is down or slow cannot hold up
 * the release and the CI runs behind it. A request or wait still running then
 * is ended too. The newest versions are asked first.
 */
export function limitSummaries(
  summarize: Summarize,
  budget = 120_000,
): Summarize {
  const deadline = Date.now() + budget;

  return async (version) => {
    const left = deadline - Date.now();

    return left > 0 ? summarize(version, AbortSignal.timeout(left)) : undefined;
  };
}

async function main() {
  const root = new URL('../', import.meta.url);
  const notesFile = fileURLToPath(new URL('release-notes.json', root));
  const apiKey = process.env.OPENROUTER_API_KEY;
  const summarize = openRouterSummary({
    apiKey,
    model: process.env.OPENROUTER_MODEL || undefined,
  });
  const next = await updateReleaseNotes({
    changelog: readFileSync(new URL('CHANGELOG.md', root), 'utf8'),
    notes: releaseNotes.parse(JSON.parse(readFileSync(notesFile, 'utf8'))),
    summarize: apiKey ? limitSummaries(retrySummary(summarize)) : summarize,
    // A GitHub Actions annotation, shown on the release run.
    warn: (message) => console.log(`::warning::${message}`),
  });

  writeFileSync(notesFile, `${JSON.stringify(next, null, 2)}\n`);
  execFileSync(
    process.execPath,
    [
      fileURLToPath(import.meta.resolve('@biomejs/biome/bin/biome')),
      'format',
      '--write',
      notesFile,
    ],
    { stdio: 'pipe' },
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}
