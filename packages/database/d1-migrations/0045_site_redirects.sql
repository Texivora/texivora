CREATE TABLE `site_redirects` (
	`target_id` text NOT NULL REFERENCES `part_targets`(`id`),
	`source` text NOT NULL,
	`target` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`target_id`, `source`)
);
