-- What became of drafts, which are deleted once a person decides on them. A
-- draft that is accepted in parts has a row for each time.
CREATE TABLE `closed_drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`draft_id` text NOT NULL,
	`application_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`agent_id` text NOT NULL,
	`kind` text NOT NULL,
	`resource_id` text NOT NULL,
	`name` text,
	`outcome` text NOT NULL,
	`by_agent` integer DEFAULT false NOT NULL,
	`execution_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`closed_at` integer NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "closed_draft_outcome" CHECK(outcome IN ('accepted', 'discarded'))
);--> statement-breakpoint
CREATE INDEX `closed_drafts_application_idx` ON `closed_drafts` (`application_id`,`closed_at`);--> statement-breakpoint
CREATE INDEX `closed_drafts_outcome_idx` ON `closed_drafts` (`outcome`,`closed_at`);--> statement-breakpoint
CREATE TABLE `closed_draft_changes` (
	`closed_id` text NOT NULL,
	`kind` text NOT NULL,
	`resource_id` text NOT NULL,
	`name` text,
	`revision` integer,
	`document` text,
	`before` text,
	PRIMARY KEY(`closed_id`, `kind`, `resource_id`),
	FOREIGN KEY (`closed_id`) REFERENCES `closed_drafts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "closed_draft_change_document_json" CHECK(document IS NULL OR json_valid(document)),
	CONSTRAINT "closed_draft_change_before_json" CHECK(before IS NULL OR json_valid(before))
);
