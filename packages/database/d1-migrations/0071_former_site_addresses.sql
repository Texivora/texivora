-- Addresses that sites had before. They stay theirs and lead to the site.
CREATE TABLE `former_site_slugs` (
	`slug` text PRIMARY KEY NOT NULL,
	`target_id` text NOT NULL,
	`left_at` integer NOT NULL,
	FOREIGN KEY (`target_id`) REFERENCES `part_targets`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
CREATE INDEX `former_site_slugs_target_idx` ON `former_site_slugs` (`target_id`,`left_at`);
