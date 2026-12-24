import { randomInt } from 'node:crypto';
import { createServer } from 'node:net';

const block = 100;

/** Whether nothing listens on the port, on either address localhost means. */
async function isFree(port) {
  for (const host of ['127.0.0.1', '::1']) {
    const free = await new Promise((resolve) => {
      const server = createServer();
      server.once('error', (error) =>
        // A machine without IPv6 has no second address to be busy.
        resolve(['EADDRNOTAVAIL', 'EAFNOSUPPORT'].includes(error.code)),
      );
      server.listen({ host, port, exclusive: true }, () =>
        server.close(() => resolve(true)),
      );
    });

    if (!free) {
      return false;
    }
  }

  return true;
}

/**
 * The first port of a free block for one run's servers. Blocks are tried at
 * random, not in order, because a commit picks its ports minutes before it
 * uses them and another checkout's run could take the next free ones. The
 * range is below the ports systems hand out and those browsers refuse.
 */
export async function findBrowserPort(
  workers,
  pick = () => 20000 + randomInt(100) * block,
) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const base = pick();
    const ports = Array.from({ length: workers }, (_, index) =>
      [0, 1, 2].map((offset) => base + index * 10 + offset),
    ).flat();
    const free = await Promise.all(ports.map(isFree));

    if (free.every(Boolean)) {
      return base;
    }
  }

  throw new Error('No free ports for the browser tests.');
}
