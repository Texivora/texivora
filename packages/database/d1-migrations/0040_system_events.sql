ALTER TABLE `site_domains` ADD `busy_until` integer;
--> statement-breakpoint
UPDATE `site_domains` SET `next_check_at` = 0, `proven_at` = coalesce(`proven_at`, unixepoch() * 1000) WHERE `status` <> 'unproven' AND `next_check_at` IS NULL;
--> statement-breakpoint
CREATE TABLE `system_events` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL REFERENCES `workspaces`(`id`),
	`application_id` text REFERENCES `applications`(`id`),
	`operation` text NOT NULL,
	`reason` text NOT NULL,
	`execution_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `system_events_workspace_idx` ON `system_events` (`workspace_id`,`created_at`);
--> statement-breakpoint
CREATE TRIGGER system_events_append_only_update BEFORE UPDATE ON system_events BEGIN SELECT RAISE(ABORT, 'system_events_append_only'); END;
--> statement-breakpoint
CREATE TRIGGER system_events_append_only_delete BEFORE DELETE ON system_events BEGIN SELECT RAISE(ABORT, 'system_events_append_only'); END;
