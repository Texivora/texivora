import type { BetterAuthOptions } from 'better-auth';

export function createAuthPolicy(baseUrl: string) {
  const origin = new URL(baseUrl).origin;
  const secure = origin.startsWith('https://');

  return {
    baseURL: origin,
    trustedOrigins: [origin],
    session: {
      expiresIn: 7 * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,
      freshAge: 60 * 60,
      cookieCache: { enabled: false },
    },
    advanced: {
      useSecureCookies: secure,
      trustedProxyHeaders: false,
      disableCSRFCheck: false,
      disableOriginCheck: false,
      crossSubDomainCookies: { enabled: false },
      defaultCookieAttributes: {
        httpOnly: true,
        secure,
        sameSite: 'lax',
        path: '/',
      },
      ipAddress: { ipAddressHeaders: ['x-texivora-client-ip'] },
    },
  } satisfies BetterAuthOptions;
}

export const authRateLimitRules = {
  '/sign-in/*': { window: 60, max: 10 },
  '/sign-up/*': { window: 60, max: 20 },
  '/change-password': { window: 60, max: 5 },
  '/change-email': { window: 60, max: 5 },
  '/request-password-reset': { window: 60, max: 3 },
  '/forget-password*': { window: 60, max: 3 },
  '/reset-password*': { window: 60, max: 5 },
  '/send-verification-email': { window: 60, max: 3 },
};
