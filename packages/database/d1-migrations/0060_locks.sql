-- What people without the action to edit locks have to leave as it is.
CREATE TABLE `locks` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`resource_id` text NOT NULL,
	`element_id` text NOT NULL,
	`property_groups` text NOT NULL,
	`set_by` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`set_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
CREATE UNIQUE INDEX `locks_element_idx` ON `locks` (`application_id`, `resource_id`, `element_id`);
