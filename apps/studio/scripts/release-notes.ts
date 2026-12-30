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
/**
 * The changes of these versions, by version. One is left out when its notes
 * could not be written, and all of them when it failed or `signal` ended it.
 */
type Summarize = (
  versions: readonly ChangelogVersion[],
  signal?: AbortSignal,
) => Promise<Readonly<Record<string, string[]>>>;

export const fallbackChange = 'Fixes and improvements';
const defaultModel = 'openrouter/free';
/** Leaves enough of the time for all of them to ask once more. */
const requestTimeout = 35_000;
/** The versions of one request, few enough for a small model to keep apart. */
const versionsAtOnce = 6;
/** Requests at the same time. A free model refuses more than a few. */
const requestsAtOnce = 2;
/** Notes that failed before are tried again, for as many versions as this. */
const maximumPending = 12;
const modelOutput = z.object({ versions: z.array(z.unknown()) });
const completion = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string() }) }))
    .min(1),
});
/** How OpenRouter says that a model failed after it answered with status 200. */
const failedCompletion = z.object({ error: z.object({ code: z.number() }) });
const instructions = `You write release notes for people who build apps and websites with Texivora Studio.
You are given the developer changelog entries for one or more versions of Studio.
Reply with JSON: {"versions": [{"version": "1.2.3", "changes": ["...", "..."]}]}, with every version you are given and at most 8 short sentences in plain language for each.
- Only describe a change in the version whose entries have it.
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
 * note, or only the newest version when there are no notes at all. Those whose
 * notes could not be written before are tried again.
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

  if (!latest) {
    return withChanges.slice(0, 1);
  }

  const failed = new Set(
    notes
      .filter(({ changes }) => changes.join() === fallbackChange)
      .map(({ version }) => version),
  );
  const isNew = ({ version }: ChangelogVersion) =>
    compareVersions(version, latest) > 0;

  return [
    ...withChanges.filter(isNew),
    ...withChanges
      .filter(({ version }) => failed.has(version))
      .slice(0, maximumPending),
  ];
}

/** Asks an OpenRouter model to rewrite the entries of versions for users. */
export function openRouterSummary({
  apiKey,
  model = defaultModel,
  request = fetch,
  warn = () => undefined,
}: {
  apiKey: string | undefined;
  model?: string | undefined;
  request?: typeof fetch;
  /** Hears why a request failed, without what was asked or answered. */
  warn?: (message: string) => void;
}): Summarize {
  return async (versions, signal) => {
    if (!apiKey) {
      return {};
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
                content: versions
                  .map(
                    ({ version, entries }) =>
                      `Version ${version}:\n${entries.map((entry) => `- ${entry}`).join('\n')}`,
                  )
                  .join('\n\n'),
              },
            ],
          }),
        },
      );

      if (!response.ok) {
        warn(`The model answered with status ${response.status}.`);

        return {};
      }

      const body: unknown = await response.json();
      const failed = failedCompletion.safeParse(body);

      if (failed.success) {
        warn(`The model answered with error ${failed.data.error.code}.`);

        return {};
      }

      const content = completion.parse(body).choices[0]?.message.content;
      // Some models wrap JSON in a code fence.
      const json = content?.replace(/^```(?:json)?\s*|\s*```$/g, '') ?? '';
      const asked = new Set(versions.map(({ version }) => version));

      // One that is malformed is left out, and the others are kept.
      return Object.fromEntries(
        modelOutput
          .parse(JSON.parse(json))
          .versions.flatMap((item) => releaseNote.safeParse(item).data ?? [])
          .filter(({ version }) => asked.has(version))
          .map(({ version, changes }) => [version, changes]),
      );
    } catch (error) {
      warn(
        `The request for release notes failed: ${error instanceof Error ? error.name : 'unknown'}.`,
      );

      return {};
    }
  };
}

/** Writes notes for every pending version, newest first. */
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
  const pending = pendingVersions(readChangelog(changelog), notes);
  const groups = Array.from(
    { length: Math.ceil(pending.length / versionsAtOnce) },
    (_, index) =>
      pending.slice(index * versionsAtOnce, (index + 1) * versionsAtOnce),
  );
  const written: Record<string, string[]> = {};

  /** Takes the next versions until none are left, the newest first. */
  async function work() {
    for (let group = groups.shift(); group; group = groups.shift()) {
      Object.assign(written, await summarize(group));
    }
  }

  await Promise.all(Array.from({ length: requestsAtOnce }, work));
  const added = pending.map(({ version }) => {
    const changes = written[version];

    if (!changes) {
      warn(
        `Release notes for Studio ${version} could not be generated, so they say "${fallbackChange}". The next release tries again.`,
      );
    }

    return { version, changes: changes ?? [fallbackChange] };
  });
  const replaced = new Set(added.map(({ version }) => version));

  return [
    ...added,
    ...notes.filter(({ version }) => !replaced.has(version)),
  ].sort((left, right) => compareVersions(right.version, left.version));
}

/**
 * Asks once more for what is missing, once rate limits are over. The wait counts
 * from the first request, so one that hung is followed at once.
 */
export function retrySummary(summarize: Summarize, wait = 20_000): Summarize {
  return async (versions, signal) => {
    const startedAt = Date.now();
    const written = await summarize(versions, signal);
    const missing = versions.filter(({ version }) => !written[version]);

    if (missing.length === 0) {
      return written;
    }

    try {
      await setTimeout(Math.max(0, startedAt + wait - Date.now()), undefined, {
        signal,
      });
    } catch {
      // Out of time.
      return written;
    }

    return { ...written, ...(await summarize(missing, signal)) };
  };
}

/**
 * Stops asking after a while, so a model that is down or slow cannot hold up
 * the release and the deploy behind it. A request or wait still running then is
 * ended too.
 */
export function limitSummaries(
  summarize: Summarize,
  budget = 60_000,
): Summarize {
  const deadline = Date.now() + budget;

  return async (versions) => {
    const left = deadline - Date.now();

    return left > 0 ? summarize(versions, AbortSignal.timeout(left)) : {};
  };
}

/** A GitHub Actions annotation, shown on the release run. */
function warn(message: string) {
  console.log(`::warning::${message}`);
}

async function main() {
  const root = new URL('../', import.meta.url);
  const notesFile = fileURLToPath(new URL('release-notes.json', root));
  const apiKey = process.env.OPENROUTER_API_KEY;
  const summarize = openRouterSummary({
    apiKey,
    model: process.env.OPENROUTER_MODEL || undefined,
    warn,
  });
  const next = await updateReleaseNotes({
    changelog: readFileSync(new URL('CHANGELOG.md', root), 'utf8'),
    notes: releaseNotes.parse(JSON.parse(readFileSync(notesFile, 'utf8'))),
    summarize: apiKey ? limitSummaries(retrySummary(summarize)) : summarize,
    warn,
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
