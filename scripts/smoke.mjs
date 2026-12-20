const checks = {
  studio: [
    ['https://studio.texivora.com/login', 200],
    // Reads the database, so it also proves the binding works.
    ['https://studio.texivora.com/api/auth/get-session', 200],
    ['https://studio.texivora.com/applications', 307],
  ],
  // No site can have this address: new ones are at most 52 characters.
  sites: [[`https://${'smoke-check-'.padEnd(60, 'x')}.texivora.app/`, 404]],
  website: [
    ['https://texivora.com/', 200],
    ['https://texivora.com/api/auth/get-session', 404],
  ],
};
const app = checks[process.argv[2]];

if (!app) {
  throw new Error('Usage: smoke.mjs <studio|sites|website>');
}

async function readStatus(url) {
  try {
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });

    return response.status;
  } catch (error) {
    return error.name;
  }
}

for (const [url, expected] of app) {
  let status = await readStatus(url);

  for (let attempt = 0; attempt < 5 && status !== expected; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    status = await readStatus(url);
  }

  console.log(`${status === expected ? 'ok' : 'FAILED'} ${url}: ${status}`);

  if (status !== expected) {
    process.exitCode = 1;
  }
}
