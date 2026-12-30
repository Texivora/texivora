-- The files of each font that the pages of a release use, to tell when a plugin
-- has others now.
ALTER TABLE project_releases ADD COLUMN fonts TEXT;
