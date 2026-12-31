import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { takePort } from './turn.mjs';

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
