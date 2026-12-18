-- Project grants get a role. Existing grants stay `client`, which reads as a
-- viewer, because the Studio running while this deploys, or one rolled back to,
-- still reads and writes `client`. A later migration converts them once no
-- such Studio remains. Invitations carry the role their grant gets; open ones
-- were for clients, so they become viewers, which that Studio ignores.
PRAGMA defer_foreign_keys = true;--> statement-breakpoint
CREATE TABLE `__new_application_grants` (
	`application_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	PRIMARY KEY(`application_id`, `user_id`),
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "application_grants_role" CHECK("__new_application_grants"."role" IN ('client', 'designer', 'editor', 'viewer'))
);
--> statement-breakpoint
INSERT INTO `__new_application_grants`("application_id", "user_id", "role") SELECT "application_id", "user_id", "role" FROM `application_grants`;--> statement-breakpoint
DROP TABLE `application_grants`;--> statement-breakpoint
ALTER TABLE `__new_application_grants` RENAME TO `application_grants`;--> statement-breakpoint
CREATE INDEX `application_grants_user_idx` ON `application_grants` (`user_id`);--> statement-breakpoint
CREATE TABLE `__new_invitations` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`email` text NOT NULL,
	`role` text DEFAULT 'viewer' NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`accepted_at` integer,
	`revoked_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "invitations_role" CHECK("__new_invitations"."role" IN ('designer', 'editor', 'viewer'))
);
--> statement-breakpoint
INSERT INTO `__new_invitations`("id", "application_id", "email", "role", "token_hash", "expires_at", "accepted_at", "revoked_at", "created_at") SELECT "id", "application_id", "email", 'viewer', "token_hash", "expires_at", "accepted_at", "revoked_at", "created_at" FROM `invitations`;--> statement-breakpoint
DROP TABLE `invitations`;--> statement-breakpoint
ALTER TABLE `__new_invitations` RENAME TO `invitations`;--> statement-breakpoint
CREATE UNIQUE INDEX `invitations_token_hash_unique` ON `invitations` (`token_hash`);--> statement-breakpoint
CREATE INDEX `invitations_application_idx` ON `invitations` (`application_id`);--> statement-breakpoint
-- Rebuilding the table dropped its trigger. An invitation's role is fixed once
-- it is sent, like the rest of its identity.
CREATE TRIGGER invitation_identity_immutable BEFORE UPDATE OF application_id, email, role, token_hash, expires_at ON invitations BEGIN SELECT RAISE(ABORT, 'invitation_identity_immutable'); END;
