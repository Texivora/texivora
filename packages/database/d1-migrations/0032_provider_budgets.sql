CREATE TABLE provider_budgets (
 id TEXT PRIMARY KEY NOT NULL,
 observed_at INTEGER NOT NULL DEFAULT 0,
 checked_at INTEGER NOT NULL DEFAULT 0,
 day INTEGER NOT NULL DEFAULT 0,
 remaining INTEGER NOT NULL DEFAULT 0,
 rpm INTEGER NOT NULL DEFAULT 20,
 blocked_until INTEGER NOT NULL DEFAULT 0,
 refresh_lease INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE provider_reservations (
 id TEXT PRIMARY KEY NOT NULL,
 budget_id TEXT NOT NULL REFERENCES provider_budgets(id),
 created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX provider_reservations_time ON provider_reservations(budget_id, created_at);
