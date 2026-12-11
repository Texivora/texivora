ALTER TABLE `applications` ADD `canvas_view` text;--> statement-breakpoint
ALTER TABLE `user_appearance` ADD `canvas_view` text DEFAULT 'page' NOT NULL;--> statement-breakpoint
ALTER TABLE `workspaces` ADD `canvas_view` text;