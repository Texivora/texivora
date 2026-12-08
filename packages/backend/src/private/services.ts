import { Layer } from 'effect';
import { Auth } from '../auth/auth';
import { Config } from '../config/config';
import { Mailer } from '../email/mailer';
import { Feedback } from '../feedback/feedback';
import { Applications } from '../services/applications';
import { Database } from '../services/database';
import { Execution } from '../services/execution';
import { Notes } from '../services/notes';
import { Pages } from '../services/pages';
import { Projects } from '../services/projects';
import { Sharing } from '../services/sharing';
import { Storage } from '../services/storage';
import { StoredImages } from '../services/stored-images';
import { Workspaces } from '../services/workspaces';

export type BackendEnvironment = {
  DB: D1Database;
  WORKSPACE_IMAGES: R2Bucket;
  LOG_LEVEL?: 'debug' | 'info' | 'warn' | 'error' | undefined;
};

// Built for each request; nothing is shared between two callers.
export function createServices(
  environment: BackendEnvironment,
  execution: Execution['Service'],
) {
  const platform = Layer.mergeAll(
    Config.layer(environment),
    Database.layer(environment.DB),
    Storage.layer(environment.WORKSPACE_IMAGES),
    Layer.succeed(Execution, execution),
  );

  return Layer.mergeAll(
    Workspaces.layer,
    Sharing.layer,
    Feedback.layer,
    Notes.layer,
    Projects.layer,
    Pages.layer,
  ).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Applications.layer,
        StoredImages.layer,
        Mailer.layer,
        Auth.layer,
      ),
    ),
    Layer.provideMerge(platform),
  );
}

export type BackendServices = Layer.Success<ReturnType<typeof createServices>>;
