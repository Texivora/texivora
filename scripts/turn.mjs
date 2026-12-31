import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Any port works, as long as each checkout on a computer uses the same one. */
const turnPort = 47813;

/** Tells what a check starts that it is part of a turn already. */
const turnName = 'TEXIVORA_CHECK_TURN';

/** Only says whose turn it is. What decides is who has the port. */
const holderFile = path.join(os.tmpdir(), 'texivora-check-turn.json');

/**
 * The port as a lock: one process has it at a time, and the system frees it
 * however that process ends, so nothing is left behind by one that crashed.
 */
export function takePort(port) {
  return new Promise((resolve, reject) => {
    const server = createServer((socket) => socket.destroy());
    server.once('error', (error) =>
      error.code === 'EADDRINUSE' ? resolve(undefined) : reject(error),
    );
    server.listen({ port, host: '127.0.0.1', exclusive: true }, () => {
      // It must not keep a check that is done from ending.
      server.unref();
      resolve(server);
    });
  });
}

function describeHolder() {
  try {
    const { what, folder, since } = JSON.parse(
      readFileSync(holderFile, 'utf8'),
    );

    return `${what} in ${folder}, since ${since}`;
  } catch {
    return 'another check';
  }
}

/**
 * Waits until no other checkout on this computer runs heavy checks. Two at once
 * need more memory than there is, and browser tests then run out of time. The
 * turn ends with this process.
 */
export async function takeTurn(what, { port = turnPort, pause = 2000 } = {}) {
  if (process.env[turnName]) {
    return undefined;
  }

  let turn = await takePort(port);
  let shown;

  while (!turn) {
    const holder = describeHolder();

    if (holder !== shown) {
      console.log(`Waiting for ${holder}.`);
      shown = holder;
    }

    await wait(pause);
    turn = await takePort(port);
  }

  process.env[turnName] = 'true';
  mkdirSync(path.dirname(holderFile), { recursive: true });
  writeFileSync(
    holderFile,
    JSON.stringify({
      what,
      folder: fileURLToPath(new URL('../', import.meta.url)),
      since: new Date().toLocaleTimeString(),
    }),
  );

  return turn;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const command = process.argv.slice(2);
  const pnpm = process.env.npm_execpath;

  if (!pnpm || !command.length) {
    throw new Error('Usage: pnpm in-turn <pnpm command>');
  }

  await takeTurn(command.join(' '));
  process.exitCode =
    spawnSync(process.execPath, [pnpm, ...command], { stdio: 'inherit' })
      .status ?? 1;
}
