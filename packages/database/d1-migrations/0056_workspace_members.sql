-- Who belongs to a workspace: its owner, and everyone that a project in it was
-- shared with. Being a member gives no access by itself. The triggers also
-- cover a Studio from before this table, which may still run during a deploy.
CREATE TABLE `workspace_members` (
	`workspace_id` text NOT NULL,
	`user_id` text NOT NULL,
	`joined_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`workspace_id`, `user_id`),
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
CREATE INDEX `workspace_members_user_idx` ON `workspace_members` (`user_id`);--> statement-breakpoint
CREATE TRIGGER workspace_owner_joins AFTER INSERT ON workspaces BEGIN INSERT INTO workspace_members (workspace_id, user_id) VALUES (NEW.id, NEW.owner_id); END;--> statement-breakpoint
CREATE TRIGGER workspace_owner_stays BEFORE DELETE ON workspace_members WHEN EXISTS (SELECT 1 FROM workspaces WHERE id = OLD.workspace_id AND owner_id = OLD.user_id) BEGIN SELECT RAISE(ABORT, 'workspace_owner_stays'); END;--> statement-breakpoint
CREATE TRIGGER application_grant_joins AFTER INSERT ON application_grants BEGIN INSERT INTO workspace_members (workspace_id, user_id) SELECT a.workspace_id, NEW.user_id FROM applications a WHERE a.id = NEW.application_id AND NOT EXISTS (SELECT 1 FROM workspace_members m WHERE m.workspace_id = a.workspace_id AND m.user_id = NEW.user_id); END;--> statement-breakpoint
INSERT INTO `workspace_members` (`workspace_id`, `user_id`, `joined_at`) SELECT `id`, `owner_id`, `created_at` FROM `workspaces`;--> statement-breakpoint
INSERT INTO `workspace_members` (`workspace_id`, `user_id`) SELECT DISTINCT a.`workspace_id`, g.`user_id` FROM `application_grants` g JOIN `applications` a ON a.`id` = g.`application_id` WHERE NOT EXISTS (SELECT 1 FROM `workspace_members` m WHERE m.`workspace_id` = a.`workspace_id` AND m.`user_id` = g.`user_id`);
