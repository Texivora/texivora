import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { takePort, takeTurn } from './turn.mjs';

const port = 47814;

test('a turn is free again however the process that had it ended', async () => {
  const script = `
    const { takePort } = await import(${JSON.stringify(new URL('./turn.mjs', import.meta.url).href)});
    const turn = await takePort(${port});
    turn.ref();
    console.log('taken');
  `;
  const holder = spawn(process.execPath, [
    '--input-type=module',
    '--eval',
    script,
  ]);
  await once(holder.stdout, 'data');

  assert.equal(await takePort(port), undefined);

  holder.kill('SIGKILL');
  await once(holder, 'exit');

  const turn = await takePort(port);
  assert.ok(turn);
  turn.close();
});

test('nobody waits for a program that takes no turns', async () => {
  const other = await takePort(47815);
  // A push that runs these tests has the turn already.
  delete process.env.TEXIVORA_CHECK_TURN;

  await assert.rejects(
    takeTurn('a test', { port: 47815, pause: 1, holders: 'nowhere.json' }),
    /Another program uses port 47815/,
  );
  other.close();
});
