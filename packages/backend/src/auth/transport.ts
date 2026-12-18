import { z } from 'zod';
import { isLocalHostname } from '../config/environment';

const ipSchema = z.union([z.ipv4(), z.ipv6()]);
const addressHeaders = [
  'forwarded',
  'x-forwarded-for',
  'x-real-ip',
  'cf-connecting-ip',
  'true-client-ip',
  'x-texivora-client-ip',
];

export function prepareAuthRequest(
  request: Request,
  config: { BETTER_AUTH_URL: string; AUTH_IP_SOURCE: 'local' | 'cloudflare' },
) {
  const base = new URL(config.BETTER_AUTH_URL);

  if (new URL(request.url).origin !== base.origin) {
    return null;
  }

  let ip = '127.0.0.1';

  if (config.AUTH_IP_SOURCE === 'cloudflare') {
    const metadata = 'cf' in request && request.cf;
    const parsed = ipSchema.safeParse(request.headers.get('cf-connecting-ip'));

    if (typeof metadata !== 'object' || metadata === null || !parsed.success) {
      return null;
    }

    ip = parsed.data;
  } else if (!isLocalHostname(base.hostname)) {
    return null;
  }

  const headers = sessionRequestHeaders(request.headers);
  headers.delete('x-forwarded-host');
  headers.delete('x-forwarded-proto');
  headers.set('x-texivora-client-ip', ip);

  return new Request(request, { headers });
}

export function sessionRequestHeaders(input: Headers) {
  const headers = new Headers(input);

  for (const name of addressHeaders) {
    headers.delete(name);
  }

  return headers;
}
