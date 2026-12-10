-- New projects start their home page in the Desktop frame, as pages created in Studio do.
DROP TRIGGER project_starter_page;
--> statement-breakpoint
CREATE TRIGGER project_starter_page AFTER INSERT ON applications BEGIN
  INSERT INTO project_pages (id, application_id, name) VALUES (NEW.id, NEW.id, 'Home');
  INSERT INTO page_revisions (page_id, application_id, revision, name, document) VALUES (NEW.id, NEW.id, 1, 'Home', '{"version":4,"nodes":[{"id":"root","parentId":null,"type":"rectangle","width":{"mode":"fixed","value":1440},"height":{"mode":"hug","min":1024},"layout":{"direction":"free","gap":0,"padding":{"top":0,"right":0,"bottom":0,"left":0},"align":"start","justify":"start","wrap":false},"text":""}]}');
END;
