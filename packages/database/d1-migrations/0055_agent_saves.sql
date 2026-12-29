-- What an agent saved by itself, until the person it works for clears it or a
-- week has passed. It is only for telling them: the audit events are the record.
CREATE TABLE `agent_saves` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`agent_id` text NOT NULL,
	`kind` text NOT NULL,
	`resource_id` text NOT NULL,
	`name` text,
	`parts` text NOT NULL,
	`requested` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
CREATE INDEX `agent_saves_owner_idx` ON `agent_saves` (`owner_id`,`created_at`);
