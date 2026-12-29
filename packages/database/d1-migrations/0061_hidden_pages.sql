-- The pages that a role can't see. The role is one that every workspace has,
-- by its name, or the ID of one that the workspace made.
CREATE TABLE `hidden_pages` (
	`page_id` text NOT NULL,
	`role` text NOT NULL,
	`application_id` text NOT NULL,
	`set_by` text NOT NULL,
	PRIMARY KEY(`page_id`, `role`),
	FOREIGN KEY (`page_id`) REFERENCES `project_pages`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`set_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
CREATE INDEX `hidden_pages_application_idx` ON `hidden_pages` (`application_id`);
