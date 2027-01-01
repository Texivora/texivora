import { Layer } from 'effect';
import { Auth } from '../auth/auth';
import { Config } from '../config/config';
import { Mailer } from '../email/mailer';
import { Feedback } from '../feedback/feedback';
import { type BrowserBinding, PageBrowser } from '../screenshots/browser';
import { Activity } from '../services/activity';
import { ActivityEntries } from '../services/activity-entries';
import { ActivityRecovery } from '../services/activity-recovery';
import { AgentSaves } from '../services/agent-saves';
import { AgentTools } from '../services/agent-tools';
import { Agents } from '../services/agents';
import { AppDrafts } from '../services/app-drafts';
import { AppEdits } from '../services/app-edits';
import { Applications } from '../services/applications';
import { Assets } from '../services/assets';
import { Checkpoint } from '../services/checkpoint';
import { Collections } from '../services/collections';
import { Components } from '../services/components';
import { Database } from '../services/database';
import { DomainUpkeep } from '../services/domain-upkeep';
import { Domains } from '../services/domains';
import { DraftActions } from '../services/draft-actions';
import { DraftCollections } from '../services/draft-collections';
import { DraftData } from '../services/draft-data';
import { DraftImages } from '../services/draft-images';
import { DraftItems } from '../services/draft-items';
import { DraftName } from '../services/draft-name';
import { DraftRedirects } from '../services/draft-redirects';
import { DraftRemovals } from '../services/draft-removals';
import { DraftStore } from '../services/draft-store';
import { Drafts } from '../services/drafts';
import { DrawnSites } from '../services/drawn-sites';
import { ElementLimits } from '../services/element-limits';
import { Execution } from '../services/execution';
import { Fonts } from '../services/fonts';
import { Hostnames } from '../services/hostnames';
import { IconPacks } from '../services/icon-packs';
import { Icons } from '../services/icons';
import { IncludedServers } from '../services/included-servers';
import { Jobs, type SampleWorkflow } from '../services/jobs';
import { type LatexBinding, LatexPdfs } from '../services/latex-pdfs';
import { Members } from '../services/members';
import { OpenPacks, type PackWorkflow } from '../services/open-packs';
import { PageContents } from '../services/page-contents';
import { Pages } from '../services/pages';
import { PluginActions } from '../services/plugin-actions';
import { PluginServers } from '../services/plugin-servers';
import { Plugins } from '../services/plugins';
import { Projects } from '../services/projects';
import { PublishedQueries } from '../services/published-queries';
import { Queries } from '../services/queries';
import { Redirects } from '../services/redirects';
import { Screenshots } from '../services/screenshots';
import { Sharing } from '../services/sharing';
import { SiteData } from '../services/site-data';
import { SiteHeads } from '../services/site-heads';
import { SitePages } from '../services/site-pages';
import { SiteStorage } from '../services/site-storage';
import { Sites } from '../services/sites';
import { SourceAnswers } from '../services/source-answers';
import { Storage } from '../services/storage';
import { StoredImages } from '../services/stored-images';
import { Themes } from '../services/themes';
import { Variables } from '../services/variables';
import { WorkspacePlugins } from '../services/workspace-plugins';
import { Workspaces } from '../services/workspaces';

export type BackendEnvironment = {
  SAMPLE_JOBS?: SampleWorkflow;
  /** Copies open icon packs; without it, only browsers can add them. */
  ICON_PACKS?: PackWorkflow | undefined;
  DB: D1Database;
  WORKSPACE_IMAGES: R2Bucket;
  /** Published site files; absent until an operator creates the bucket. */
  SITES?: R2Bucket | undefined;
  /** Takes pictures of pages; without it, agents get none. */
  BROWSER?: BrowserBinding | undefined;
  /**
   * Makes PDFs of LaTeX; without it, plugins say that this can't be done.
   * Wrangler types a binding to another Worker as a `Fetcher`.
   */
  LATEX?: LatexBinding | Fetcher | undefined;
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
    SiteStorage.layer(environment.SITES),
    PageBrowser.layer(environment.BROWSER),
    Layer.succeed(Execution, execution),
  );

  return Layer.mergeAll(
    Jobs.layer(environment.SAMPLE_JOBS),
    Workspaces.layer,
    Members.layer,
    Sharing.layer,
    Feedback.layer,
    PluginServers.layer,
    AgentTools.layer,
    Projects.layer,
    AppEdits.layer,
    PageContents.layer,
    Sites.layer,
    Domains.layer,
    Redirects.layer,
    DomainUpkeep.layer,
    Drafts.layer,
    ActivityRecovery.layer.pipe(
      Layer.provideMerge(ActivityEntries.layer),
      Layer.provideMerge(Activity.layer),
    ),
    Screenshots.layer,
    Assets.layer,
    OpenPacks.layer(environment.ICON_PACKS),
  ).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Agents.layer,
        AgentSaves.layer,
        Plugins.layer,
        IconPacks.layer,
      ),
    ),
    Layer.provideMerge(Layer.mergeAll(AppDrafts.layer, DraftRemovals.layer)),
    Layer.provideMerge(
      Layer.mergeAll(DraftActions.layer, WorkspacePlugins.layer),
    ),
    Layer.provideMerge(Hostnames.layer),
    // Drafts of apps are checked and drawn as saved ones are.
    Layer.provideMerge(Pages.layer),
    Layer.provideMerge(DrawnSites.layer),
    // Publishing and item changes render sites with their live data.
    Layer.provideMerge(
      Layer.mergeAll(
        Fonts.layer,
        Icons.layer,
        PluginActions.layer,
        SiteHeads.layer,
      ),
    ),
    Layer.provideMerge(SiteData.layer),
    Layer.provideMerge(Layer.mergeAll(SitePages.layer, SourceAnswers.layer)),
    Layer.provideMerge(PublishedQueries.layer),
    Layer.provideMerge(Queries.layer),
    // Pages and publishing read the components their copies name.
    Layer.provideMerge(Components.layer),
    Layer.provideMerge(
      DraftData.layer.pipe(Layer.provideMerge(DraftCollections.layer)),
    ),
    Layer.provideMerge(
      Layer.mergeAll(
        DraftItems.layer,
        DraftImages.layer,
        DraftRedirects.layer,
        DraftName.layer,
      ),
    ),
    Layer.provideMerge(DraftStore.layer),
    Layer.provideMerge(Layer.mergeAll(Variables.layer, ElementLimits.layer)),
    // Queries and variables read the collections they name.
    Layer.provideMerge(Collections.layer),
    // Publishing renders with the project's theme.
    Layer.provideMerge(Themes.layer),
    Layer.provideMerge(
      Layer.mergeAll(
        Applications.layer,
        StoredImages.layer,
        Mailer.layer,
        Auth.layer,
      ),
    ),
    // Everything that someone does passes the checkpoint.
    Layer.provideMerge(
      Layer.mergeAll(
        Checkpoint.layer,
        LatexPdfs.layer(environment.LATEX as LatexBinding | undefined),
      ).pipe(
        Layer.provideMerge(IncludedServers.layer),
        Layer.provideMerge(platform),
      ),
    ),
  );
}

export type BackendServices = Layer.Success<ReturnType<typeof createServices>>;
