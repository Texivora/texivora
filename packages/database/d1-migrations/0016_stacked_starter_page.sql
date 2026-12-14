-- New projects start their Home page as a vertical stack that stretches its content, as pages created in Studio do.
DROP TRIGGER project_starter_page;--> statement-breakpoint
CREATE TRIGGER project_starter_page AFTER INSERT ON applications BEGIN
  INSERT INTO project_parts (id, application_id, kind, name, archived_at) VALUES (NEW.id, NEW.id, 'web', 'Web app', CASE WHEN NEW.project_type IN ('cms', 'api') THEN unixepoch() * 1000 END);
  INSERT INTO project_parts (id, application_id, kind, name) SELECT lower(hex(randomblob(16))), NEW.id, 'backend', 'Backend' WHERE NEW.project_type IN ('application', 'api');
  INSERT INTO project_parts (id, application_id, kind, name) SELECT lower(hex(randomblob(16))), NEW.id, 'content', 'Content' WHERE NEW.project_type = 'cms';
  INSERT INTO part_targets (id, part_id, application_id, platform) VALUES (NEW.id, NEW.id, NEW.id, 'site');
  INSERT INTO project_pages (id, application_id, part_id, name) VALUES (NEW.id, NEW.id, NEW.id, 'Home');
  INSERT INTO page_revisions (page_id, application_id, revision, name, document) VALUES (NEW.id, NEW.id, 1, 'Home', '{"version":4,"nodes":[{"id":"root","parentId":null,"type":"rectangle","width":{"mode":"fixed","value":1440},"height":{"mode":"hug","min":1024},"layout":{"direction":"vertical","gap":0,"padding":{"top":0,"right":0,"bottom":0,"left":0},"align":"stretch","justify":"start","wrap":false},"text":""}]}');
END;
