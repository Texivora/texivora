CREATE TABLE `draft_files` (
	`id` text PRIMARY KEY NOT NULL,
	`draft_id` text REFERENCES `drafts`(`id`) ON DELETE set null,
	`key` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `draft_files_draft_idx` ON `draft_files` (`draft_id`);
