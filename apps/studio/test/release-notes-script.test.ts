import { describe, expect, it, vi } from 'vite-plus/test';
import {
  fallbackChange,
  limitSummaries,
  openRouterSummary,
  pendingVersions,
  readChangelog,
  retrySummary,
  updateReleaseNotes,
} from '../scripts/release-notes';

const changelog = `# @texivora/studio

## 0.13.0

### Minor Changes

- abc1234: Add tabs per resource. The \`part.add\` operation
  now runs from the sidebar.

### Patch Changes

- Updated dependencies [abc1234]
  - @texivora/ui@0.7.0

## 0.12.1

### Patch Changes

- Updated dependencies [0b5f6d8]
  - @texivora/ui@0.6.0

## 0.12.0

- 9dace7c: Add parts to a project.
`;

function reply(content: string) {
  return vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    Response.json({ choices: [{ message: { content } }] }),
  );
}

describe('Studio release notes generation', () => {
  it('reads changelog entries without hashes or dependency updates', () => {
    expect(readChangelog(changelog)).toEqual([
      {
        version: '0.13.0',
        entries: [
          'Add tabs per resource. The `part.add` operation now runs from the sidebar.',
        ],
      },
      { version: '0.12.1', entries: [] },
      { version: '0.12.0', entries: ['Add parts to a project.'] },
    ]);
  });

  it('writes notes only for versions newer than the newest note', () => {
    const versions = readChangelog(changelog);

    expect(
      pendingVersions(versions, [
        { version: '0.12.0', changes: ['Parts.'] },
      ]).map((item) => item.version),
    ).toEqual(['0.13.0']);
    expect(pendingVersions(versions, []).map((item) => item.version)).toEqual([
      '0.13.0',
    ]);
  });

  it('keeps validated model output and falls back otherwise', async () => {
    const request = reply('```json\n{"changes":["Open pages in tabs."]}\n```');
    const warn = vi.fn();
    const notes = await updateReleaseNotes({
      changelog,
      notes: [{ version: '0.12.0', changes: ['Parts.'] }],
      summarize: openRouterSummary({ apiKey: 'key', request }),
      warn,
    });

    expect(notes).toEqual([
      { version: '0.13.0', changes: ['Open pages in tabs.'] },
      { version: '0.12.0', changes: ['Parts.'] },
    ]);
    expect(warn).not.toHaveBeenCalled();
    expect(JSON.parse(String(request.mock.calls[0]?.[1]?.body)).model).toBe(
      'openrouter/free',
    );

    for (const summarize of [
      openRouterSummary({ apiKey: undefined }),
      openRouterSummary({ apiKey: 'key', request: reply('{"changes":[]}') }),
      openRouterSummary({ apiKey: 'key', request: reply('not json') }),
    ]) {
      const fallback = await updateReleaseNotes({
        changelog,
        notes: [{ version: '0.12.0', changes: ['Parts.'] }],
        summarize,
        warn,
      });

      expect(fallback[0]).toEqual({
        version: '0.13.0',
        changes: [fallbackChange],
      });
    }

    expect(warn).toHaveBeenCalledTimes(3);
  });
});

it('tries a failed summary once more', async () => {
  const replies = [undefined, ['Added sharing']];
  const summarize = retrySummary(async () => replies.shift(), 0);

  expect(await summarize({ version: '0.2.0', entries: ['Sharing'] })).toEqual([
    'Added sharing',
  ]);
});

it('stops asking once its time is up', async () => {
  const ask = vi.fn(async () => ['Added sharing']);
  const version = { version: '0.2.0', entries: ['Sharing'] };

  expect(await limitSummaries(ask, 60_000)(version)).toEqual(['Added sharing']);
  expect(await limitSummaries(ask, 0)(version)).toBeUndefined();
  expect(ask).toHaveBeenCalledTimes(1);
});

it('ends a retry that would outlast its time', async () => {
  const version = { version: '0.2.0', entries: ['Sharing'] };
  // Answers only when it is ended, like a model that hangs.
  const hang = vi.fn(
    (_: typeof version, signal?: AbortSignal) =>
      new Promise<undefined>((resolve) =>
        signal?.addEventListener('abort', () => resolve(undefined)),
      ),
  );
  const fail = vi.fn(async () => undefined);

  // The time runs out during the request, then during the wait after one.
  expect(
    await limitSummaries(retrySummary(hang, 0), 20)(version),
  ).toBeUndefined();
  expect(
    await limitSummaries(retrySummary(fail, 60_000), 20)(version),
  ).toBeUndefined();
  expect(hang).toHaveBeenCalledTimes(1);
  expect(fail).toHaveBeenCalledTimes(1);
});
