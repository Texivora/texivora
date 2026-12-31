const checks = {
  // It has no address. Only Studio reaches it, through a binding.
  latex: [],
  studio: [
    ['https://studio.texivora.com/login', 200],
    // Reads the database, so it also proves the binding works.
    ['https://studio.texivora.com/api/auth/get-session', 200],
    ['https://studio.texivora.com/applications', 307],
  ],
  // No site can have this address: new ones are at most 52 characters. Its
  // page proves the Worker answered, not another origin's 404.
  sites: [
    [
      `https://${'smoke-check-'.padEnd(60, 'x')}.texivora.app/`,
      404,
      'No published site lives at this address.',
    ],
  ],
  website: [
    ['https://texivora.com/', 200],
    ['https://texivora.com/api/auth/get-session', 404],
  ],
};
const app = checks[process.argv[2]];

if (!app) {
  throw new Error('Usage: smoke.mjs <studio|latex|sites|website>');
}

/** The response's status, and whether it says `text` when that is given. */
async function readOutcome(url, text) {
  try {
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });
    const said = !text || (await response.text()).includes(text);

    return said ? response.status : `${response.status} from elsewhere`;
  } catch (error) {
    return error.name;
  }
}

for (const [url, expected, text] of app) {
  let status = await readOutcome(url, text);

  for (let attempt = 0; attempt < 5 && status !== expected; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    status = await readOutcome(url, text);
  }

  console.log(`${status === expected ? 'ok' : 'FAILED'} ${url}: ${status}`);

  if (status !== expected) {
    process.exitCode = 1;
  }
}
