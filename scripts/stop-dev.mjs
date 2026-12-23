import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { RouteStore } from 'portless';
import { findDevProcesses, findStaleRoutes } from './dev-processes.mjs';

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));

function listWindowsProcesses() {
  const script = `
    [Console]::OutputEncoding = [Text.Encoding]::UTF8
    Get-CimInstance Win32_Process | ForEach-Object {
      [pscustomobject]@{
        pid = $_.ProcessId
        ppid = $_.ParentProcessId
        name = $_.Name
        command = "$($_.CommandLine)"
        started = if ($_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } else { 0 }
      }
    } | ConvertTo-Json -Compress`;

  return JSON.parse(
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true },
    ),
  );
}

function listUnixProcesses() {
  const output = execFileSync('ps', ['-axww', '-o', 'pid=,ppid=,args='], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });

  return output.split('\n').flatMap((line) => {
    const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);

    if (!match) {
      return [];
    }

    const [, pid, ppid, command] = match;

    return {
      pid: Number(pid),
      ppid: Number(ppid),
      name: path.basename(command.split(' ', 1)[0]),
      command,
      // Orphans move to process 1 here, so parent IDs are never out of date.
      started: 0,
    };
  });
}

/** Signals a process, or with 0 only checks it. False once it is gone. */
function signal(pid, name) {
  try {
    process.kill(pid, name);

    return true;
  } catch (error) {
    if (error.code === 'ESRCH') {
      return false;
    }

    throw error;
  }
}

async function stop(processes) {
  for (const { pid } of processes) {
    signal(pid, 'SIGTERM');
  }

  const deadline = Date.now() + 5000;
  let running = processes;

  while (running.length > 0 && Date.now() < deadline) {
    await delay(100);
    running = running.filter(({ pid }) => signal(pid, 0));
  }

  for (const { pid } of running) {
    signal(pid, 'SIGKILL');
  }
}

const processes =
  process.platform === 'win32' ? listWindowsProcesses() : listUnixProcesses();
const running = findDevProcesses(processes, root);

if (running.length > 0) {
  await stop(running);
  console.log(
    `Stopped ${running.length} processes left from an earlier pnpm dev.`,
  );
}

function releaseRoutes() {
  const routes = new RouteStore(
    process.env.PORTLESS_STATE_DIR ?? path.join(homedir(), '.portless'),
  );

  for (const { hostname, pid } of findStaleRoutes(
    routes.loadRoutes(),
    processes,
  )) {
    routes.remove([hostname], pid);
    console.log(`Released ${hostname}, left from an earlier pnpm dev.`);
  }
}

if (!['0', 'false', 'skip'].includes(process.env.PORTLESS ?? '')) {
  try {
    releaseRoutes();
  } catch (error) {
    // Portless repairs its own files as it starts, so the apps still can.
    console.warn(`Portless addresses were not checked: ${error.message}`);
  }
}
