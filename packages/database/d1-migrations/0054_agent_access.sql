-- How much an agent may do by itself. Each person has a default, which a
-- workspace or a project can override. The last choice is the one that counts,
-- and the ones before it stay as a record.
CREATE TABLE `agent_access_choices` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`access` text NOT NULL,
	`execution_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "agent_access_choices_access" CHECK("agent_access_choices"."access" in ('draft', 'ask', 'direct'))
);--> statement-breakpoint
CREATE INDEX `agent_access_choices_actor_idx` ON `agent_access_choices` (`actor_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `workspaces` ADD `agent_access` text;--> statement-breakpoint
ALTER TABLE `applications` ADD `agent_access` text;
