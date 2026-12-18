ALTER TABLE background_jobs ADD COLUMN command TEXT NOT NULL DEFAULT 'active' CHECK(command IN ('active', 'paused', 'stopped'));
--> statement-breakpoint
ALTER TABLE background_jobs ADD COLUMN dismissed_at INTEGER;
--> statement-breakpoint
ALTER TABLE background_jobs ADD COLUMN control_synced INTEGER NOT NULL DEFAULT 1;
