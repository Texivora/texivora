import { sql } from 'drizzle-orm';
import type { DatabaseExecutor } from './index';

export function withActorTransaction<T>(
  db: DatabaseExecutor,
  actorId: string,
  operation: (
    tx: Parameters<Parameters<DatabaseExecutor['transaction']>[0]>[0],
  ) => Promise<T>,
) {
  if (!actorId) {
    throw new Error('Authenticated database actor required.');
  }

  return db.transaction(async (tx) => {
    const [previous] = await tx.execute<{ actor: string | null }>(
      sql`SELECT current_setting('app.actor_id', true) AS actor`,
    );
    await tx.execute(sql`SELECT set_config('app.actor_id', ${actorId}, true)`);
    const result = await operation(tx);
    await tx.execute(
      sql`SELECT set_config('app.actor_id', ${previous?.actor ?? ''}, true)`,
    );

    return result;
  });
}
