-- The title and description of a page for search results, which the SEO plugin
-- keeps in the page itself now. The columns they had stay for the version that
-- still runs while this is deployed, and go in a later migration. Pages of the
-- first three formats can't have settings, so those keep none.
DROP TRIGGER page_revision_update_denied;
--> statement-breakpoint
UPDATE page_revisions SET document = json_set(document, '$.settings', json(CASE
  WHEN coalesce(title, '') = '' THEN json_object('seo', json_object('description', description))
  WHEN coalesce(description, '') = '' THEN json_object('seo', json_object('title', title))
  ELSE json_object('seo', json_object('title', title, 'description', description))
END)) WHERE (coalesce(title, '') <> '' OR coalesce(description, '') <> '') AND document ->> '$.version' > 3;
--> statement-breakpoint
CREATE TRIGGER page_revision_update_denied BEFORE UPDATE ON page_revisions BEGIN SELECT RAISE(ABORT, 'page_revision_immutable'); END;
--> statement-breakpoint
UPDATE draft_changes SET document = json_set(document, '$.document.settings', json(CASE
  WHEN coalesce(document ->> '$.title', '') = '' THEN json_object('seo', json_object('description', document ->> '$.description'))
  WHEN coalesce(document ->> '$.description', '') = '' THEN json_object('seo', json_object('title', document ->> '$.title'))
  ELSE json_object('seo', json_object('title', document ->> '$.title', 'description', document ->> '$.description'))
END)) WHERE kind = 'page' AND (coalesce(document ->> '$.title', '') <> '' OR coalesce(document ->> '$.description', '') <> '');
--> statement-breakpoint
UPDATE draft_changes SET document = json_remove(document, '$.title', '$.description') WHERE kind = 'page';
