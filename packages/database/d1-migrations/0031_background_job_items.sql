CREATE TABLE background_job_items (
  job_id TEXT NOT NULL REFERENCES background_jobs(id),
  position INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('running', 'completed', 'failed')),
  PRIMARY KEY(job_id, position)
);
--> statement-breakpoint
WITH RECURSIVE positions(position) AS (SELECT 0 UNION ALL SELECT position + 1 FROM positions WHERE position < 99)
INSERT INTO background_job_items (job_id, position, status)
SELECT background_jobs.id, positions.position, 'completed'
FROM background_jobs JOIN positions ON positions.position < background_jobs.completed;
