import '@tanstack/react-start/server-only';
import { getOperations } from './backend';

const checkEveryMs = 250;
const maxChecks = 120;

/**
 * Sends the notifications as one line of JSON each time they change, until no
 * job is running. It is a plain response because the browser leaves it early:
 * Start's own stream reader reports every early exit as an error.
 */
export function sampleProgressResponse() {
  const operations = getOperations();
  const encoder = new TextEncoder();
  let checks = 0;
  let previous = '';
  let closed = false;

  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      while (!closed) {
        if (checks > 0) {
          await new Promise((resolve) => setTimeout(resolve, checkEveryMs));
        }

        if (closed) {
          return;
        }

        const rows = await operations.jobs.list();
        const serialized = JSON.stringify(rows);
        const changed = serialized !== previous;
        const finished =
          ++checks >= maxChecks ||
          !rows.some(
            (job) =>
              job.kind === 'sample' &&
              (job.status === 'queued' || job.status === 'running'),
          );

        // The browser may have left while the rows were loading.
        if (closed) {
          return;
        }

        if (changed) {
          previous = serialized;
          controller.enqueue(encoder.encode(`${serialized}\n`));
        }

        if (finished) {
          closed = true;
          controller.close();
        }

        if (changed) {
          return;
        }
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(body, {
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Type': 'application/x-ndjson',
    },
  });
}
