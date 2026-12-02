-- Run as the migration owner after migrations. The platform_app login must already exist.
-- Keep privileges explicit: new tables receive no automatic runtime access.
BEGIN;

DO $$
DECLARE
  runtime_oid oid;
BEGIN
  SELECT oid INTO runtime_oid FROM pg_roles
    WHERE rolname = 'platform_app' AND rolcanlogin AND NOT rolsuper AND NOT rolcreatedb
      AND NOT rolcreaterole AND NOT rolreplication AND NOT rolbypassrls;
  IF runtime_oid IS NULL THEN
    RAISE EXCEPTION 'Provision platform_app as a restricted login before applying runtime privileges';
  END IF;
  IF EXISTS (SELECT FROM pg_auth_members WHERE member = runtime_oid)
    OR EXISTS (SELECT FROM pg_database WHERE datname = current_database() AND datdba = runtime_oid)
    OR EXISTS (SELECT FROM pg_namespace WHERE nspname IN ('public', 'drizzle') AND nspowner = runtime_oid)
    OR EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname IN ('public', 'drizzle') AND c.relowner = runtime_oid)
    OR EXISTS (SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proowner = runtime_oid) THEN
    RAISE EXCEPTION 'Runtime role must have no role memberships or application object ownership';
  END IF;
END
$$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM platform_app;
GRANT USAGE ON SCHEMA public TO platform_app;
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM platform_app;
-- Table-level REVOKE does not remove earlier column grants. Reset those too.
DO $$
DECLARE
  target record;
BEGIN
  FOR target IN
    SELECT c.relname, string_agg(format('%I', a.attname), ', ' ORDER BY a.attnum) AS columns
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
    GROUP BY c.relname
  LOOP
    EXECUTE format('REVOKE ALL PRIVILEGES (%s) ON TABLE public.%I FROM platform_app', target.columns, target.relname);
  END LOOP;
END
$$;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM platform_app;
REVOKE ALL ON SCHEMA drizzle FROM platform_app;

DO $$
BEGIN
  EXECUTE format('REVOKE CREATE, TEMPORARY ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('REVOKE ALL ON DATABASE %I FROM platform_app', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO platform_app', current_database());
END
$$;

-- Better Auth owns authentication and session lifecycle; these are server-only tables.
GRANT SELECT, INSERT, UPDATE, DELETE ON users, sessions, accounts, verifications TO platform_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth_rate_limits TO platform_app;

GRANT SELECT, INSERT ON workspaces, applications TO platform_app;
GRANT UPDATE (name, image_key, deleted_at) ON workspaces TO platform_app;
GRANT UPDATE (name, description, external_url) ON applications TO platform_app;
GRANT SELECT, INSERT, DELETE ON application_grants TO platform_app;
GRANT SELECT, INSERT ON invitations TO platform_app;
GRANT UPDATE (revoked_at) ON invitations TO platform_app;

-- No SELECT, UPDATE, DELETE, TRUNCATE, ownership or grant option for runtime audit access.
GRANT INSERT ON audit_events TO platform_app;

GRANT EXECUTE ON FUNCTION public.platform_actor_id(), public.platform_owns_workspace(text, boolean), public.platform_owns_application(text), public.platform_can_read_application(text), public.platform_accept_invitation(text, text, text) TO platform_app;

COMMIT;
