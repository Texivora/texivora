ALTER TABLE `applications` ADD `link_target` text;--> statement-breakpoint
ALTER TABLE `user_appearance` ADD `link_target` text DEFAULT 'current' NOT NULL;--> statement-breakpoint
ALTER TABLE `workspaces` ADD `link_target` text;