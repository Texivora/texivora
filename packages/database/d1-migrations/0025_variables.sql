CREATE TABLE `project_variables` (
	`application_id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "project_variables_revision_positive" CHECK("project_variables"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE `variable_revisions` (
	`application_id` text NOT NULL,
	`revision` integer NOT NULL,
	`document` text NOT NULL,
	`actor_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`application_id`, `revision`),
	FOREIGN KEY (`application_id`) REFERENCES `project_variables`(`application_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "variable_revision_positive" CHECK("variable_revisions"."revision" > 0),
	CONSTRAINT "variable_document_json" CHECK(json_valid("variable_revisions"."document"))
);
