-- An invitation also keeps the role of the workspace that it was sent with.
DROP TRIGGER invitation_identity_immutable;
--> statement-breakpoint
CREATE TRIGGER invitation_identity_immutable BEFORE UPDATE OF application_id, email, role, role_id, token_hash, expires_at ON invitations BEGIN SELECT RAISE(ABORT, 'invitation_identity_immutable'); END;
