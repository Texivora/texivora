/** Which running processes belong to this checkout's `pnpm dev`. */

// Browser tests start Wrangler with --config, so they never match.
const devCommands = [
  /\/portless\/dist\/cli\.js run vp dev\b/,
  /\/vite-plus\/bin\/vp dev\b/,
  /\/wrangler\/(?:bin\/wrangler|wrangler-dist\/cli)\.js dev --port\b/,
];
// Every project shares the proxy, which the first app to need it starts.
const proxy = /\/portless\/dist\/cli\.js proxy start\b/;
const helpers = /^(?:workerd|esbuild)(?:\.exe)?$/i;

function normalize(command) {
  return command.replaceAll('"', '').replace(/[\\/]+/g, '/');
}

function runsFrom(root, command) {
  const directory = normalize(`${root}/`).toLowerCase();
  const [, rest] = command.toLowerCase().split(directory, 2);

  // A worktree inside the checkout has its own servers.
  return /^(?:apps\/[^/]+\/)?node_modules\//.test(rest ?? '');
}

/**
 * The dev servers started from `root` and everything they started, plus
 * helpers whose server is already gone. Other tools that mention the
 * checkout, such as editors and browser tests, are left alone.
 */
export function findDevProcesses(processes, root) {
  const byId = new Map(processes.map((entry) => [entry.pid, entry]));
  const found = new Set(
    processes.filter((entry) => {
      const command = normalize(entry.command);

      if (!runsFrom(root, command)) {
        return false;
      }

      const orphaned = entry.ppid === 1 || !byId.has(entry.ppid);

      return (
        devCommands.some((pattern) => pattern.test(command)) ||
        (orphaned && helpers.test(entry.name))
      );
    }),
  );

  // A Set also visits what is added while it is being read.
  for (const parent of found) {
    for (const entry of processes) {
      // Windows reuses process IDs, so a child must be newer than its parent.
      if (
        entry.ppid === parent.pid &&
        entry.started >= parent.started &&
        !proxy.test(normalize(entry.command))
      ) {
        found.add(entry);
      }
    }
  }

  return [...found];
}

/**
 * Texivora's portless addresses whose recorded owner is no longer portless.
 * After a restart, Windows can give that process ID to an unrelated program,
 * and portless then refuses to start the app.
 */
export function findStaleRoutes(routes, processes) {
  return routes.filter((route) => {
    if (!/(?:^|\.)texivora\.localhost$/.test(route.hostname)) {
      return false;
    }

    const owner = processes.find((entry) => entry.pid === route.pid);

    if (!owner) {
      return false;
    }

    // An owner exists before its address does, so a newer one took its ID.
    if (owner.started > (route.registeredAt ?? Number.POSITIVE_INFINITY)) {
      return true;
    }

    return owner.command
      ? !owner.command.includes('portless')
      : !/^node(?:\.exe)?$/i.test(owner.name);
  });
}
