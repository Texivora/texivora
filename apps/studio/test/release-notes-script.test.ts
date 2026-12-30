import { setTimeout } from 'node:timers/promises';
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
    // Notes that could not be written are tried again.
    expect(
      pendingVersions(versions, [
        { version: '0.13.0', changes: ['Tabs.'] },
        { version: '0.12.0', changes: [fallbackChange] },
      ]).map((item) => item.version),
    ).toEqual(['0.12.0']);
  });

  it('keeps validated model output and falls back otherwise', async () => {
    const request = reply(
      '```json\n{"versions":[{"version":"0.13.0","changes":["Open pages in tabs."]},{"version":"9.0.0","changes":["Not asked for."]},{"version":"0.12.1"}]}\n```',
    );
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
      openRouterSummary({ apiKey: 'key', request: reply('{"versions":[]}') }),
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

const sharing = { version: '0.2.0', entries: ['Sharing'] };
const themes = { version: '0.1.0', entries: ['Themes'] };

it('asks once more for the versions without notes', async () => {
  const ask = vi
    .fn()
    .mockResolvedValueOnce({ '0.1.0': ['Added themes'] })
    .mockResolvedValueOnce({ '0.2.0': ['Added sharing'] });

  expect(await retrySummary(ask, 0)([sharing, themes])).toEqual({
    '0.1.0': ['Added themes'],
    '0.2.0': ['Added sharing'],
  });
  expect(ask.mock.calls[1]?.[0]).toEqual([sharing]);
});

it('asks again at once after a request that took as long as the wait', async () => {
  const ask = vi.fn(async () => {
    await setTimeout(600);

    return {};
  });
  // Too little time for the wait to start only after the first request.
  await limitSummaries(retrySummary(ask, 500), 1_000)([sharing]);

  expect(ask).toHaveBeenCalledTimes(2);
});

it('says which error came with status 200', async () => {
  const warn = vi.fn();
  const request = vi.fn(async () => Response.json({ error: { code: 502 } }));

  expect(
    await openRouterSummary({ apiKey: 'key', request, warn })([sharing]),
  ).toEqual({});
  expect(warn).toHaveBeenCalledWith('The model answered with error 502.');
});

it('stops asking once its time is up', async () => {
  const written = { '0.2.0': ['Added sharing'] };
  const ask = vi.fn(async () => written);

  expect(await limitSummaries(ask, 60_000)([sharing])).toEqual(written);
  expect(await limitSummaries(ask, 0)([sharing])).toEqual({});
  expect(ask).toHaveBeenCalledTimes(1);
});

it('ends a retry that would outlast its time', async () => {
  // Answers only when it is ended, like a model that hangs.
  const hang = vi.fn(
    (_: unknown, signal?: AbortSignal) =>
      new Promise<Record<string, string[]>>((resolve) =>
        signal?.addEventListener('abort', () => resolve({})),
      ),
  );
  const fail = vi.fn(async () => ({}));

  // The time runs out during the request, then during the wait after one.
  expect(await limitSummaries(retrySummary(hang, 0), 20)([sharing])).toEqual(
    {},
  );
  expect(
    await limitSummaries(retrySummary(fail, 60_000), 20)([sharing]),
  ).toEqual({});
  expect(hang).toHaveBeenCalledTimes(1);
  expect(fail).toHaveBeenCalledTimes(1);
});
