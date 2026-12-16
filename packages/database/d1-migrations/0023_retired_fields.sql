-- Removed fields, whose values items keep until they are erased. Existing
-- collections have none. Added in place rather than rebuilt, because items
-- refer to collections.
ALTER TABLE `project_collections` ADD `retired_fields` text DEFAULT '[]' NOT NULL CONSTRAINT "project_collection_retired_fields_json" CHECK(json_valid("retired_fields"));
