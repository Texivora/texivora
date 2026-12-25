import { isDeepStrictEqual } from 'node:util';

/**
 * JSON with comments and trailing commas. No package reads it, because the job
 * that chooses CI's checks runs before any is installed.
 */
export function parseJsonc(text) {
  const keepStrings = (_match, string) => string ?? '';

  return JSON.parse(
    text
      .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, keepStrings)
      .replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, keepStrings),
  );
}

function withoutProduction(text) {
  const config = parseJsonc(text);

  if (!config?.env?.production) {
    throw new Error('Not a Worker config with a production environment.');
  }

  const {
    env: { production: _production, ...env },
    ...rest
  } = config;

  return { ...rest, env };
}

/**
 * The apps whose wrangler.jsonc changed only under `env.production`. Tests and
 * local builds never read that part, so only a deploy can go wrong. Anything
 * that cannot be compared counts as an ordinary change.
 */
export function productionConfigApps(files, readBefore, readAfter) {
  return (files ?? []).flatMap((file) => {
    const app = /^apps\/(studio|sites|website)\/wrangler\.jsonc$/.exec(
      file,
    )?.[1];

    if (!app) {
      return [];
    }

    try {
      return isDeepStrictEqual(
        withoutProduction(readBefore(file)),
        withoutProduction(readAfter(file)),
      )
        ? [app]
        : [];
    } catch {
      return [];
    }
  });
}
