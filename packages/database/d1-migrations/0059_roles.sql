-- Roles that a workspace makes itself, and what each can and can't do.
CREATE TABLE `roles` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text NOT NULL,
	`starts_with` text NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "roles_starts_with" CHECK("roles"."starts_with" IN ('everything', 'nothing'))
);--> statement-breakpoint
CREATE UNIQUE INDEX `roles_workspace_idx` ON `roles` (`id`, `workspace_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `roles_name_idx` ON `roles` (`workspace_id`, `name` COLLATE NOCASE);--> statement-breakpoint
CREATE TABLE `role_rules` (
	`role_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`action` text NOT NULL,
	`allows` integer NOT NULL,
	PRIMARY KEY(`role_id`, `action`),
	FOREIGN KEY (`role_id`, `workspace_id`) REFERENCES `roles`(`id`, `workspace_id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
-- A grant or invitation with one of these says `viewer` in `role`, so a Studio
-- from before this never gives more than the role does.
ALTER TABLE `application_grants` ADD `role_id` text REFERENCES `roles`(`id`);--> statement-breakpoint
ALTER TABLE `invitations` ADD `role_id` text REFERENCES `roles`(`id`) ON DELETE set null;--> statement-breakpoint
CREATE INDEX `application_grants_role_idx` ON `application_grants` (`role_id`);--> statement-breakpoint
CREATE INDEX `invitations_role_idx` ON `invitations` (`role_id`);
