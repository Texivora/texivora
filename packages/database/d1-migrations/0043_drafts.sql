CREATE TABLE `drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL REFERENCES `applications`(`id`),
	`owner_id` text NOT NULL REFERENCES `users`(`id`),
	`agent_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `drafts_owner_idx` ON `drafts` (`owner_id`,`application_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `drafts_expires_idx` ON `drafts` (`expires_at`);
--> statement-breakpoint
CREATE TABLE `draft_changes` (
	`draft_id` text NOT NULL REFERENCES `drafts`(`id`) ON DELETE cascade,
	`kind` text NOT NULL,
	`resource_id` text NOT NULL,
	`revision` integer NOT NULL,
	`document` text NOT NULL,
	PRIMARY KEY(`draft_id`, `kind`, `resource_id`),
	CONSTRAINT `draft_change_revision_positive` CHECK(`revision` > 0),
	CONSTRAINT `draft_change_document_json` CHECK(json_valid(`document`))
);
--> statement-breakpoint
ALTER TABLE `audit_events` ADD `agent_id` text;
