CREATE TRIGGER audit_append_only_update BEFORE UPDATE ON audit_events BEGIN SELECT RAISE(ABORT, 'audit_append_only'); END;
--> statement-breakpoint
CREATE TRIGGER audit_append_only_delete BEFORE DELETE ON audit_events BEGIN SELECT RAISE(ABORT, 'audit_append_only'); END;
--> statement-breakpoint
CREATE TRIGGER workspace_owner_immutable BEFORE UPDATE OF owner_id ON workspaces WHEN NEW.owner_id <> OLD.owner_id BEGIN SELECT RAISE(ABORT, 'workspace_owner_immutable'); END;
--> statement-breakpoint
CREATE TRIGGER application_scope_immutable BEFORE UPDATE OF workspace_id ON applications WHEN NEW.workspace_id <> OLD.workspace_id BEGIN SELECT RAISE(ABORT, 'application_scope_immutable'); END;
--> statement-breakpoint
CREATE TRIGGER invitation_identity_immutable BEFORE UPDATE OF application_id, email, token_hash, expires_at ON invitations BEGIN SELECT RAISE(ABORT, 'invitation_identity_immutable'); END;
