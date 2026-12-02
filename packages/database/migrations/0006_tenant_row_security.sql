-- Actor identity is set only by the authenticated server inside a transaction.
CREATE FUNCTION public.platform_actor_id() RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp
AS $$ SELECT nullif(current_setting('app.actor_id', true), '') $$;
--> statement-breakpoint
CREATE FUNCTION public.platform_owns_workspace(target text, include_deleted boolean DEFAULT false) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$ SELECT EXISTS (SELECT FROM public.workspaces w WHERE w.id = target AND w.owner_id = public.platform_actor_id() AND (include_deleted OR w.deleted_at IS NULL)) $$;
--> statement-breakpoint
CREATE FUNCTION public.platform_owns_application(target text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$ SELECT EXISTS (SELECT FROM public.applications a JOIN public.workspaces w ON w.id = a.workspace_id WHERE a.id = target AND w.owner_id = public.platform_actor_id() AND w.deleted_at IS NULL) $$;
--> statement-breakpoint
CREATE FUNCTION public.platform_can_read_application(target text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$ SELECT EXISTS (SELECT FROM public.applications a JOIN public.workspaces w ON w.id = a.workspace_id WHERE a.id = target AND w.deleted_at IS NULL AND (w.owner_id = public.platform_actor_id() OR EXISTS (SELECT FROM public.application_grants g WHERE g.application_id = a.id AND g.user_id = public.platform_actor_id()))) $$;
--> statement-breakpoint
CREATE FUNCTION public.platform_accept_invitation(token text, execution text, event_id text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  actor text := public.platform_actor_id();
  recipient text;
  scope text;
  invitation public.invitations%ROWTYPE;
BEGIN
  SELECT lower(u.email) INTO recipient FROM public.users u WHERE u.id = actor;
  IF recipient IS NULL THEN RETURN NULL; END IF;
  SELECT w.id INTO scope FROM public.invitations i
    JOIN public.applications a ON a.id = i.application_id
    JOIN public.workspaces w ON w.id = a.workspace_id
    WHERE i.token_hash = token AND i.email = recipient AND w.deleted_at IS NULL
    FOR SHARE OF w;
  IF scope IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO invitation FROM public.invitations i WHERE i.token_hash = token FOR UPDATE;
  IF invitation.id IS NULL OR invitation.email <> recipient OR invitation.accepted_at IS NOT NULL
    OR invitation.revoked_at IS NOT NULL OR invitation.expires_at <= clock_timestamp() THEN RETURN NULL; END IF;
  INSERT INTO public.application_grants (application_id, user_id, role)
    VALUES (invitation.application_id, actor, 'client') ON CONFLICT DO NOTHING;
  UPDATE public.invitations SET accepted_at = clock_timestamp() WHERE id = invitation.id;
  INSERT INTO public.audit_events (id, actor_id, workspace_id, application_id, operation, execution_id)
    VALUES (event_id, actor, scope, invitation.application_id, 'invitation.accepted', execution);
  RETURN invitation.application_id;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.platform_actor_id(), public.platform_owns_workspace(text, boolean), public.platform_owns_application(text), public.platform_can_read_application(text), public.platform_accept_invitation(text, text, text) FROM PUBLIC;
--> statement-breakpoint
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY workspace_read ON public.workspaces FOR SELECT USING (owner_id = public.platform_actor_id());
CREATE POLICY workspace_insert ON public.workspaces FOR INSERT WITH CHECK (owner_id = public.platform_actor_id() AND deleted_at IS NULL);
CREATE POLICY workspace_update ON public.workspaces FOR UPDATE USING (owner_id = public.platform_actor_id() AND deleted_at IS NULL) WITH CHECK (owner_id = public.platform_actor_id());
--> statement-breakpoint
CREATE POLICY application_read ON public.applications FOR SELECT USING (public.platform_owns_workspace(workspace_id) OR public.platform_can_read_application(id));
CREATE POLICY application_insert ON public.applications FOR INSERT WITH CHECK (public.platform_owns_workspace(workspace_id));
CREATE POLICY application_update ON public.applications FOR UPDATE USING (public.platform_owns_workspace(workspace_id)) WITH CHECK (public.platform_owns_workspace(workspace_id));
--> statement-breakpoint
CREATE POLICY grant_read ON public.application_grants FOR SELECT USING (public.platform_owns_application(application_id) OR (user_id = public.platform_actor_id() AND public.platform_can_read_application(application_id)));
CREATE POLICY grant_insert ON public.application_grants FOR INSERT WITH CHECK (public.platform_owns_application(application_id));
CREATE POLICY grant_delete ON public.application_grants FOR DELETE USING (public.platform_owns_application(application_id));
--> statement-breakpoint
CREATE POLICY invitation_read ON public.invitations FOR SELECT USING (public.platform_owns_application(application_id));
CREATE POLICY invitation_insert ON public.invitations FOR INSERT WITH CHECK (public.platform_owns_application(application_id) AND accepted_at IS NULL AND revoked_at IS NULL);
CREATE POLICY invitation_update ON public.invitations FOR UPDATE USING (public.platform_owns_application(application_id)) WITH CHECK (public.platform_owns_application(application_id));
--> statement-breakpoint
CREATE POLICY audit_insert ON public.audit_events FOR INSERT WITH CHECK (actor_id = public.platform_actor_id() AND public.platform_owns_workspace(workspace_id, true) AND (application_id IS NULL OR EXISTS (SELECT FROM public.applications a WHERE a.id = audit_events.application_id AND a.workspace_id = audit_events.workspace_id)));
