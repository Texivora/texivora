CREATE TABLE `user_appearance` (
	`user_id` text PRIMARY KEY NOT NULL,
	`icon_shape` text DEFAULT 'circle' NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "user_appearance_shape" CHECK("user_appearance"."icon_shape" in ('circle', 'rounded', 'square'))
);
--> statement-breakpoint
CREATE TABLE `user_appearance_events` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`execution_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TRIGGER user_appearance_events_append_only_update BEFORE UPDATE ON user_appearance_events BEGIN SELECT RAISE(ABORT, 'audit_append_only'); END;
--> statement-breakpoint
CREATE TRIGGER user_appearance_events_append_only_delete BEFORE DELETE ON user_appearance_events BEGIN SELECT RAISE(ABORT, 'audit_append_only'); END;
