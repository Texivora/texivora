ALTER TABLE "applications" ADD CONSTRAINT "applications_scope_unique" UNIQUE("id","workspace_id");--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_application_scope_fk" FOREIGN KEY ("application_id","workspace_id") REFERENCES "public"."applications"("id","workspace_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_grants" ADD CONSTRAINT "application_grants_client_role" CHECK ("application_grants"."role" = 'client');
