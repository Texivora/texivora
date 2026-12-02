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
      await db.execute(
        sql`DELETE FROM ${authRateLimits} WHERE ${authRateLimits.expiresAt} <= statement_timestamp() AND ${authRateLimits.keyHash} IN (SELECT ${authRateLimits.keyHash} FROM ${authRateLimits} WHERE ${authRateLimits.expiresAt} <= statement_timestamp() LIMIT 100)`,
      );
      const expiresAt = sql`statement_timestamp() + ${rule.window} * interval '1 second'`;
      const [result] = await db
        .insert(authRateLimits)
        .values({ keyHash, count: 1, expiresAt })
        .onConflictDoUpdate({
          target: authRateLimits.keyHash,
          set: {
            count: sql`CASE WHEN ${authRateLimits.expiresAt} <= statement_timestamp() THEN 1 ELSE LEAST(${authRateLimits.count} + 1, ${rule.max + 1}) END`,
            expiresAt: sql`CASE WHEN ${authRateLimits.expiresAt} <= statement_timestamp() THEN ${expiresAt} ELSE ${authRateLimits.expiresAt} END`,
          },
        })
        .returning({
          count: authRateLimits.count,
          retryAfter: sql<number>`LEAST(${rule.window}, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (${authRateLimits.expiresAt} - statement_timestamp())))))::integer`,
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
