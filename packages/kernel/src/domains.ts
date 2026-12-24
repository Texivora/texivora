import { parse } from 'tldts';
import { z } from 'zod';

// Kept out of the package's main entry: the list of public suffixes is large.

/** Domains that are ours, which nobody can connect to their own site. */
const ownDomains = new Set(['texivora.app', 'texivora.com']);

const hostLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** A host name in lower case ASCII, or undefined when it has anything else. */
function asciiHost(input: string) {
  // A port, path, sign-in or wildcard would be dropped or kept unnoticed.
  if (/[\s/\\:@?#%*]/.test(input)) {
    return undefined;
  }

  const address = `http://${input}`;

  if (!URL.canParse(address)) {
    return undefined;
  }

  const host = new URL(address).hostname.replace(/\.$/, '');

  return host.length <= 253 &&
    host.split('.').every((label) => hostLabel.test(label))
    ? host
    : undefined;
}

/** What a host is under the public suffix list, services' suffixes included. */
function suffixOf(host: string) {
  return parse(host, { allowPrivateDomains: true });
}

function isPublicDomain(host: string) {
  const { domain, isIcann, isIp, isPrivate } = suffixOf(host);

  // Without a domain it is a suffix itself, such as co.uk or github.io.
  return !!domain && !isIp && (!!isIcann || !!isPrivate);
}

/**
 * A domain someone can connect to their site, such as `www.example.com`. It
 * comes out in lower case ASCII, so one domain has one spelling.
 */
export const customDomain = z
  .string()
  .trim()
  .max(253)
  .transform((input, context) => {
    const host = asciiHost(input);

    if (!host || !isPublicDomain(host)) {
      context.addIssue({
        code: 'custom',
        message: 'Enter a domain you own, such as www.example.com.',
      });

      return z.NEVER;
    }

    if (ownDomains.has(suffixOf(host).domain ?? '')) {
      context.addIssue({
        code: 'custom',
        message: 'This domain belongs to Texivora. Use one you own.',
        params: { reason: 'ours' },
      });

      return z.NEVER;
    }

    return host;
  });

/** Whether it is a whole domain, such as `example.com`, without `www`. */
export function isBareDomain(domain: string) {
  return suffixOf(domain).domain === domain;
}

/** The domain someone registered, such as `example.com` for its `www`. */
export function registeredDomain(domain: string) {
  return suffixOf(domain).domain ?? domain;
}

/**
 * The CNAME record that points a domain at us. Its target is for one site's
 * claim only, so the record also proves the domain. `host` is its name the way
 * DNS providers ask for it, without the registered domain.
 */
export function domainPointer(domain: string, code: string, target: string) {
  return {
    host: isBareDomain(domain)
      ? '@'
      : domain.slice(0, -registeredDomain(domain).length - 1),
    name: domain,
    value: `${code}.${target}`,
  };
}

/** The TXT record that proves a domain whose CNAME record can't be seen. */
export function domainProof(domain: string, code: string) {
  return {
    host: '_texivora',
    name: `_texivora.${registeredDomain(domain)}`,
    value: `texivora-verify=${code}`,
  };
}
