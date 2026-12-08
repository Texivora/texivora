CREATE TABLE `page_revisions` (
	`page_id` text NOT NULL,
	`application_id` text NOT NULL,
	`revision` integer NOT NULL,
	`name` text NOT NULL,
	`document` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`page_id`, `revision`),
	FOREIGN KEY (`page_id`,`application_id`) REFERENCES `project_pages`(`id`,`application_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "page_revision_positive" CHECK("page_revisions"."revision" > 0),
	CONSTRAINT "page_document_json" CHECK(json_valid("page_revisions"."document"))
);
--> statement-breakpoint
CREATE TABLE `project_pages` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`name` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "project_page_revision_positive" CHECK("project_pages"."revision" > 0)
);
--> statement-breakpoint
CREATE INDEX `project_pages_application_idx` ON `project_pages` (`application_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `project_pages_scope_unique` ON `project_pages` (`id`,`application_id`);
--> statement-breakpoint
INSERT INTO project_pages (id, application_id, name) SELECT id, id, 'Home' FROM applications;
--> statement-breakpoint
INSERT INTO page_revisions (page_id, application_id, revision, name, document) SELECT id, application_id, 1, name, '{"version":1,"nodes":[{"id":"root","type":"container","parentId":null,"layout":"vertical","gap":"medium","padding":"medium"}]}' FROM project_pages;
--> statement-breakpoint
CREATE TRIGGER project_starter_page AFTER INSERT ON applications BEGIN
  INSERT INTO project_pages (id, application_id, name) VALUES (NEW.id, NEW.id, 'Home');
  INSERT INTO page_revisions (page_id, application_id, revision, name, document) VALUES (NEW.id, NEW.id, 1, 'Home', '{"version":1,"nodes":[{"id":"root","type":"container","parentId":null,"layout":"vertical","gap":"medium","padding":"medium"}]}');
END;
--> statement-breakpoint
CREATE TRIGGER project_page_identity_immutable BEFORE UPDATE OF id, application_id ON project_pages BEGIN SELECT RAISE(ABORT, 'page_identity_immutable'); END;
--> statement-breakpoint
CREATE TRIGGER page_revision_update_denied BEFORE UPDATE ON page_revisions BEGIN SELECT RAISE(ABORT, 'page_revision_immutable'); END;
--> statement-breakpoint
CREATE TRIGGER page_revision_delete_denied BEFORE DELETE ON page_revisions BEGIN SELECT RAISE(ABORT, 'page_revision_immutable'); END;
