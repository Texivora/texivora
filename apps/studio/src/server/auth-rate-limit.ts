import '@tanstack/react-start/server-only';
import type { Database } from '@texivora/database';
import { authRateLimits } from '@texivora/database/schema';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

const ruleSchema = z.object({
  window: z.number().int().min(1).max(86400),
  max: z.number().int().min(1).max(1000000),
});

export function createAuthRateLimitStorage(db: Database, secret: string) {
  const encoder = new TextEncoder();

  return {
    async consume(key: string, input: { window: number; max: number }) {
      const rule = ruleSchema.parse(input);
      const signingKey = crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign'],
      );
      const signature = await crypto.subtle.sign(
        'HMAC',
        await signingKey,
        encoder.encode(`auth-rate-limit:${key}`),
      );
      const keyHash = Array.from(new Uint8Array(signature), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('');
      await db.run(
        sql`DELETE FROM ${authRateLimits} WHERE ${authRateLimits.expiresAt} <= (CAST(unixepoch('subsec') * 1000 AS INTEGER)) AND ${authRateLimits.keyHash} IN (SELECT ${authRateLimits.keyHash} FROM ${authRateLimits} WHERE ${authRateLimits.expiresAt} <= (CAST(unixepoch('subsec') * 1000 AS INTEGER)) LIMIT 100)`,
      );
      const expiresAt = sql`(CAST(unixepoch('subsec') * 1000 AS INTEGER)) + ${rule.window * 1000}`;
      const [result] = await db
        .insert(authRateLimits)
        .values({ keyHash, count: 1, expiresAt })
        .onConflictDoUpdate({
          target: authRateLimits.keyHash,
          set: {
            count: sql`CASE WHEN ${authRateLimits.expiresAt} <= (CAST(unixepoch('subsec') * 1000 AS INTEGER)) THEN 1 ELSE MIN(${authRateLimits.count} + 1, ${rule.max + 1}) END`,
            expiresAt: sql`CASE WHEN ${authRateLimits.expiresAt} <= (CAST(unixepoch('subsec') * 1000 AS INTEGER)) THEN ${expiresAt} ELSE ${authRateLimits.expiresAt} END`,
          },
        })
        .returning({
          count: authRateLimits.count,
          retryAfter: sql<number>`MIN(${rule.window}, MAX(1, CAST((${authRateLimits.expiresAt} - CAST(unixepoch('subsec') * 1000 AS INTEGER) + 999) / 1000 AS INTEGER)))`,
        });

      if (!result) {
        throw new Error('Rate-limit storage unavailable.');
      }

      return {
        allowed: result.count <= rule.max,
        retryAfter: result.count <= rule.max ? null : result.retryAfter,
      };
    },
  };
}
