import ipaddr from 'ipaddr.js';
import { z } from 'zod';

/** What sends a request. Tests answer in its place. */
export type Send = (address: string, init: RequestInit) => Promise<Response>;

/** Names that only mean something inside a network. */
const privateNames =
  /(?:^|\.)(?:localhost|local|localdomain|internal|intranet|private|lan|home|corp|arpa|onion|test|invalid|example)$/;
const resolver = 'https://cloudflare-dns.com/dns-query';
const recordTypes = { A: 1, AAAA: 28 };
const answer = z.object({
  Answer: z.array(z.object({ type: z.number(), data: z.string() })).default([]),
});

/** Whether an address can be asked for at all, before looking up its name. */
export function isWebAddress(address: URL) {
  const name = address.hostname;

  return (
    address.protocol === 'https:' &&
    address.port === '' &&
    address.username === '' &&
    address.password === '' &&
    name.includes('.') &&
    !name.endsWith('.') &&
    // Numbers in any notation have become a plain IP address by now.
    !ipaddr.isValid(name.replace(/^\[|\]$/g, '')) &&
    !privateNames.test(name)
  );
}

/** The address someone typed, with or without `https://`. */
export function parseWebAddress(text: string) {
  const typed = text.trim();
  const full = /^[a-z][a-z\d+.-]*:\/\//i.test(typed)
    ? typed.replace(/^http:/i, 'https:')
    : `https://${typed}`;

  if (!URL.canParse(full)) {
    return undefined;
  }

  const address = new URL(full);
  address.hash = '';

  return isWebAddress(address) ? address : undefined;
}

/**
 * Whether a name leads to the public internet. Every address it has must, as
 * the request could go to any of them.
 */
export async function isPublicName(
  name: string,
  send: Send,
  signal: AbortSignal,
) {
  const found = await Promise.all(
    Object.entries(recordTypes).map(async ([record, type]) => {
      const response = await send(
        `${resolver}?name=${encodeURIComponent(name)}&type=${record}`,
        { headers: { accept: 'application/dns-json' }, signal },
      );

      if (!response.ok) {
        throw new Error('The name could not be looked up.');
      }

      return answer
        .parse(await response.json())
        .Answer.filter((item) => item.type === type)
        .map((item) => item.data);
    }),
  );
  const addresses = found.flat();

  return (
    addresses.length > 0 &&
    addresses.every(
      (address) =>
        ipaddr.isValid(address) && ipaddr.parse(address).range() === 'unicast',
    )
  );
}
