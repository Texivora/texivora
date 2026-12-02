import { z } from 'zod';
import { feedbackMarker } from './issue';

export type GitHubSettings = {
  repository: string;
  appId: string;
  installationId: string;
  privateKey: string;
};

const tokenResponse = z.object({ token: z.string() });
const issueResponse = z.object({
  number: z.number(),
  state: z.enum(['open', 'closed']).optional(),
  html_url: z.url(),
  body: z.string().nullish(),
});

function base64Url(bytes: Uint8Array) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

async function createAppToken({ appId, privateKey }: GitHubSettings) {
  const encoder = new TextEncoder();
  const der = atob(
    privateKey
      .replaceAll(String.raw`\n`, '')
      .replace(/-----[^-]+-----/g, '')
      .replace(/\s/g, ''),
  );
  const key = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(der, (character) => character.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const now = Math.floor(Date.now() / 1000);
  const content = [
    { alg: 'RS256', typ: 'JWT' },
    { iat: now - 60, exp: now + 540, iss: appId },
  ]
    .map((part) => base64Url(encoder.encode(JSON.stringify(part))))
    .join('.');
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    encoder.encode(content),
  );

  return `${content}.${base64Url(new Uint8Array(signature))}`;
}

async function request(
  path: string,
  token: string,
  body?: unknown,
): Promise<unknown> {
  const response = await fetch(`https://api.github.com${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'user-agent': 'texivora-studio',
      'x-github-api-version': '2022-11-28',
    },
    signal: AbortSignal.timeout(15_000),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  if (!response.ok) {
    throw new Error(`GitHub responded with ${response.status}.`);
  }

  return response.json();
}

/** Returns the existing issue when an earlier attempt already created it. */
export async function openIssue(
  settings: GitHubSettings,
  id: string,
  issue: { title: string; body: string; labels: string[] },
) {
  const { token } = tokenResponse.parse(
    await request(
      `/app/installations/${settings.installationId}/access_tokens`,
      await createAppToken(settings),
      {
        repositories: [settings.repository.split('/')[1]],
        permissions: { issues: 'write' },
      },
    ),
  );
  const path = `/repos/${settings.repository}/issues`;
  const recent = z
    .array(issueResponse)
    .parse(
      await request(`${path}?labels=feedback&state=all&per_page=100`, token),
    );
  const marker = feedbackMarker(id);
  const existing = recent.find((item) => item.body?.includes(marker));
  const created =
    existing ?? issueResponse.parse(await request(path, token, issue));

  return {
    number: created.number,
    url: created.html_url,
    isClosed: created.state === 'closed',
  };
}
