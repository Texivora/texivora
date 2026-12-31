import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getOperations, getSitesUrl } from './backend';
import { getJobInput } from './input';
import { sampleProgressResponse } from './sample-progress';

export const controlSampleJob = createServerFn({ method: 'POST' })
  .validator(getJobInput('control'))
  .handler(({ data }) => getOperations().jobs.control(data));
export const startSampleJob = createServerFn({ method: 'POST' })
  .validator(getJobInput('start'))
  .handler(({ data }) => getOperations().jobs.start(data));
export const listNotifications = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().jobs.list(),
);

export const streamSampleProgress = createServerFn({ method: 'GET' }).handler(
  () => sampleProgressResponse(),
);

import {
  getActivityInput,
  getAgentInput,
  getAgentToolInput,
  getAppDraftInput,
  getAppearanceInput,
  getApplicationAccessInput,
  getApplicationInput,
  getAssetInput,
  getCollectionInput,
  getComponentsInput,
  getDomainInput,
  getDraftInput,
  getFontInput,
  getIconInput,
  getInvitationInput,
  getItemInput,
  getMemberInput,
  getPageInput,
  getPartInput,
  getPluginInput,
  getProjectInput,
  getQueryInput,
  getRedirectInput,
  getSiteInput,
  getSourceInput,
  getThemeInput,
  getVariablesInput,
  getWorkspaceInput,
} from './input';

export const listAgents = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().agents.list(),
);
export const describeAgent = createServerFn({ method: 'GET' })
  .validator(getAgentInput('describe'))
  .handler(({ data }) => getOperations().agents.describe(data));
export const disconnectAgent = createServerFn({ method: 'POST' })
  .validator(getAgentInput('disconnect'))
  .handler(({ data }) => getOperations().agents.disconnect(data));
export const clearAgentSave = createServerFn({ method: 'POST' })
  .validator(getAgentInput('clearSave'))
  .handler(({ data }) => getOperations().agents.clearSave(data));
export const setAgentAccess = createServerFn({ method: 'POST' })
  .validator(getAgentInput('setAccess'))
  .handler(({ data }) => getOperations().agents.setAccess(data));
export const setWorkspaceAgentAccess = createServerFn({ method: 'POST' })
  .validator(getAgentInput('setWorkspaceAccess'))
  .handler(({ data }) => getOperations().agents.setWorkspaceAccess(data));
export const setProjectAgentAccess = createServerFn({ method: 'POST' })
  .validator(getAgentInput('setProjectAccess'))
  .handler(({ data }) => getOperations().agents.setProjectAccess(data));
export const getAppearance = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().appearance.get(),
);

export const listProjects = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().projects.list(),
);
export const listPages = createServerFn({ method: 'GET' })
  .validator(getPageInput('list'))
  .handler(({ data }) => getOperations().pages.list(data));
export const listPageTargets = createServerFn({ method: 'GET' })
  .validator(getPageInput('targets'))
  .handler(({ data }) => getOperations().pages.targets(data));
export const getPage = createServerFn({ method: 'GET' })
  .validator(getPageInput('get'))
  .handler(({ data }) => getOperations().pages.get(data));
export const getPageContents = createServerFn({ method: 'GET' })
  .validator(getPageInput('contents'))
  .handler(({ data }) => getOperations().pages.contents(data));
// Reads only, but what someone wrote can be too long for an address.
export const previewPageContents = createServerFn({ method: 'POST' })
  .validator(getPageInput('previewContents'))
  .handler(({ data }) => getOperations().pages.previewContents(data));
export const savePageContents = createServerFn({ method: 'POST' })
  .validator(getPageInput('saveContents'))
  .handler(({ data }) => getOperations().pages.saveContents(data));
export const createPage = createServerFn({ method: 'POST' })
  .validator(getPageInput('create'))
  .handler(({ data }) => getOperations().pages.create(data));
export const savePage = createServerFn({ method: 'POST' })
  .validator(getPageInput('save'))
  .handler(({ data }) => getOperations().pages.save(data));
export const deletePage = createServerFn({ method: 'POST' })
  .validator(getPageInput('delete'))
  .handler(({ data }) => getOperations().pages.delete(data));
export const createProject = createServerFn({ method: 'POST' })
  .validator(getProjectInput('create'))
  .handler(({ data }) => getOperations().projects.create(data));
export const addPart = createServerFn({ method: 'POST' })
  .validator(getPartInput('add'))
  .handler(({ data }) => getOperations().parts.add(data));
export const copyPart = createServerFn({ method: 'POST' })
  .validator(getPartInput('copy'))
  .handler(({ data }) => getOperations().parts.copy(data));
export const archivePart = createServerFn({ method: 'POST' })
  .validator(getPartInput('archive'))
  .handler(({ data }) => getOperations().parts.archive(data));
export const restorePart = createServerFn({ method: 'POST' })
  .validator(getPartInput('restore'))
  .handler(({ data }) => getOperations().parts.restore(data));
export const renamePart = createServerFn({ method: 'POST' })
  .validator(getPartInput('rename'))
  .handler(({ data }) => getOperations().parts.rename(data));
export const setProjectCanvasView = createServerFn({ method: 'POST' })
  .validator(getProjectInput('canvasView'))
  .handler(({ data }) => getOperations().projects.canvasView(data));
export const setProjectLinkTarget = createServerFn({ method: 'POST' })
  .validator(getProjectInput('linkTarget'))
  .handler(({ data }) => getOperations().projects.linkTarget(data));
export const publishSite = createServerFn({ method: 'POST' })
  .validator(getSiteInput('publish'))
  .handler(({ data }) => getOperations().sites.publish(data));
export const unpublishSite = createServerFn({ method: 'POST' })
  .validator(getSiteInput('unpublish'))
  .handler(({ data }) => getOperations().sites.unpublish(data));
export const changeSiteAddress = createServerFn({ method: 'POST' })
  .validator(getSiteInput('changeAddress'))
  .handler(({ data }) => getOperations().sites.changeAddress(data));
export const setAutoPublish = createServerFn({ method: 'POST' })
  .validator(getSiteInput('autoPublish'))
  .handler(({ data }) => getOperations().sites.autoPublish(data));
export const publishSavedSite = createServerFn({ method: 'POST' })
  .validator(getSiteInput('publishSaved'))
  .handler(({ data }) => getOperations().sites.publishSaved(data));
export const listReleases = createServerFn({ method: 'GET' })
  .validator(getSiteInput('releases'))
  .handler(async ({ data }) => {
    const result = await getOperations().sites.releases(data);

    return { ...result, sitesUrl: getSitesUrl() };
  });
export const listReleasesUsingField = createServerFn({ method: 'GET' })
  .validator(getSiteInput('usingField'))
  .handler(({ data }) => getOperations().sites.usingField(data));
export const restoreRelease = createServerFn({ method: 'POST' })
  .validator(getSiteInput('restore'))
  .handler(({ data }) => getOperations().sites.restore(data));
export const readRelease = createServerFn({ method: 'GET' })
  .validator(getSiteInput('read'))
  .handler(({ data }) => getOperations().sites.read(data));
export const listDomains = createServerFn({ method: 'GET' })
  .validator(getDomainInput('list'))
  .handler(({ data }) => getOperations().domains.list(data));
export const addDomain = createServerFn({ method: 'POST' })
  .validator(getDomainInput('add'))
  .handler(({ data }) => getOperations().domains.add(data));
export const checkDomain = createServerFn({ method: 'POST' })
  .validator(getDomainInput('check'))
  .handler(({ data }) => getOperations().domains.check(data));
export const removeDomain = createServerFn({ method: 'POST' })
  .validator(getDomainInput('remove'))
  .handler(({ data }) => getOperations().domains.remove(data));
export const listRedirects = createServerFn({ method: 'GET' })
  .validator(getRedirectInput('list'))
  .handler(({ data }) => getOperations().redirects.list(data));
export const saveRedirect = createServerFn({ method: 'POST' })
  .validator(getRedirectInput('save'))
  .handler(({ data }) => getOperations().redirects.save(data));
export const removeRedirect = createServerFn({ method: 'POST' })
  .validator(getRedirectInput('remove'))
  .handler(({ data }) => getOperations().redirects.remove(data));
export const listActivity = createServerFn({ method: 'GET' })
  .validator(getActivityInput('list'))
  .handler(({ data }) => getOperations().activity.list(data));
export const openActivityEntry = createServerFn({ method: 'GET' })
  .validator(getActivityInput('open'))
  .handler(({ data }) => getOperations().activity.open(data));
export const drawActivityEntry = createServerFn({ method: 'GET' })
  .validator(getActivityInput('draw'))
  .handler(({ data }) => getOperations().activity.draw(data));
export const recoverActivity = createServerFn({ method: 'POST' })
  .validator(getActivityInput('recover'))
  .handler(({ data }) => getOperations().activity.recover(data));
export const getTheme = createServerFn({ method: 'GET' })
  .validator(getThemeInput('get'))
  .handler(({ data }) => getOperations().themes.get(data));
export const saveTheme = createServerFn({ method: 'POST' })
  .validator(getThemeInput('save'))
  .handler(({ data }) => getOperations().themes.save(data));
export const readWebsiteTheme = createServerFn({ method: 'POST' })
  .validator(getThemeInput('readWebsite'))
  .handler(({ data }) => getOperations().themes.readWebsite(data));
export const askForTheme = createServerFn({ method: 'GET' })
  .validator(getDraftInput('askForTheme'))
  .handler(({ data }) => getOperations().drafts.askForTheme(data));
export const getLatestThemeProposal = createServerFn({ method: 'GET' })
  .validator(getDraftInput('latestTheme'))
  .handler(({ data }) => getOperations().drafts.latestTheme(data));
export const readThemeProposal = createServerFn({ method: 'GET' })
  .validator(getDraftInput('readTheme'))
  .handler(({ data }) => getOperations().drafts.readTheme(data));
export const discardThemeProposal = createServerFn({ method: 'POST' })
  .validator(getDraftInput('discardTheme'))
  .handler(({ data }) => getOperations().drafts.discardTheme(data));
export const listAppDrafts = createServerFn({ method: 'GET' })
  .validator(getAppDraftInput('list'))
  .handler(({ data }) => getOperations().appDrafts.list(data));
export const previewAppDraft = createServerFn({ method: 'GET' })
  .validator(getAppDraftInput('preview'))
  .handler(({ data }) => getOperations().appDrafts.preview(data));
export const acceptAppDraft = createServerFn({ method: 'POST' })
  .validator(getAppDraftInput('accept'))
  .handler(({ data }) => getOperations().appDrafts.accept(data));
export const reviewAppEdits = createServerFn({ method: 'GET' })
  .validator(getAppDraftInput('reviewEdits'))
  .handler(({ data }) => getOperations().appDrafts.reviewEdits(data));
export const previewSavedApp = createServerFn({ method: 'GET' })
  .validator(getAppDraftInput('previewSaved'))
  .handler(({ data }) => getOperations().appDrafts.previewSaved(data));
export const acceptAppEdits = createServerFn({ method: 'POST' })
  .validator(getAppDraftInput('acceptEdits'))
  .handler(({ data }) => getOperations().appDrafts.acceptEdits(data));
export const discardAppDraft = createServerFn({ method: 'POST' })
  .validator(getAppDraftInput('discard'))
  .handler(({ data }) => getOperations().appDrafts.discard(data));
export const listAssets = createServerFn({ method: 'GET' })
  .validator(getAssetInput('list'))
  .handler(({ data }) => getOperations().assets.list(data));
export const deleteAsset = createServerFn({ method: 'POST' })
  .validator(getAssetInput('delete'))
  .handler(({ data }) => getOperations().assets.delete(data));
export const listPlugins = createServerFn({ method: 'GET' })
  .validator(getPluginInput('list'))
  .handler(({ data }) => getOperations().plugins.list(data));
export const installPlugin = createServerFn({ method: 'POST' })
  .validator(getPluginInput('install'))
  .handler(({ data }) => getOperations().plugins.install(data));
export const runProjectPlugin = createServerFn({ method: 'POST' })
  .validator(getPluginInput('run'))
  .handler(async ({ data }) => {
    const { answer, autoPublish } = await getOperations().plugins.run(data);

    // An action can give nothing back.
    return { answer: z.json().parse(answer ?? null), autoPublish };
  });
export const getToolParts = createServerFn({ method: 'GET' })
  .validator(getAgentToolInput('parts'))
  .handler(async ({ data }) => {
    const { address, plugins } = await getOperations().agentTools.parts(data);

    // Their schemas are plain JSON, which has no type for the way to Studio.
    return { address, plugins: z.json().parse(plugins) };
  });
export const getWaitingCalls = createServerFn({ method: 'GET' })
  .validator(getAgentToolInput('waiting'))
  .handler(({ data }) => getOperations().agentTools.waiting(data));
export const acceptWaitingCall = createServerFn({ method: 'POST' })
  .validator(getAgentToolInput('accept'))
  .handler(({ data }) => getOperations().agentTools.accept(data));
export const discardWaitingCall = createServerFn({ method: 'POST' })
  .validator(getAgentToolInput('discard'))
  .handler(({ data }) => getOperations().agentTools.discard(data));
export const runWorkspacePlugin = createServerFn({ method: 'POST' })
  .validator(getPluginInput('runForWorkspace'))
  .handler(async ({ data }) => {
    const answer = await getOperations().plugins.runForWorkspace(data);

    // An action can give nothing back.
    return z.json().parse(answer ?? null);
  });
export const installPluginForWorkspace = createServerFn({ method: 'POST' })
  .validator(getPluginInput('installForWorkspace'))
  .handler(({ data }) => getOperations().plugins.installForWorkspace(data));
export const removePlugin = createServerFn({ method: 'POST' })
  .validator(getPluginInput('remove'))
  .handler(({ data }) => getOperations().plugins.remove(data));
export const startIconPack = createServerFn({ method: 'POST' })
  .validator(getPluginInput('startPack'))
  .handler(({ data }) => getOperations().plugins.startPack(data));
export const readPackIcons = createServerFn({ method: 'GET' })
  .validator(getPluginInput('readIcons'))
  .handler(({ data }) => getOperations().plugins.readIcons(data));
export const startIconChange = createServerFn({ method: 'POST' })
  .validator(getPluginInput('startIconChange'))
  .handler(({ data }) => getOperations().plugins.startIconChange(data));
export const storeIcons = createServerFn({ method: 'POST' })
  .validator(getPluginInput('storeIcons'))
  .handler(({ data }) => getOperations().plugins.storeIcons(data));
export const finishIconPack = createServerFn({ method: 'POST' })
  .validator(getPluginInput('finishPack'))
  .handler(({ data }) => getOperations().plugins.finishPack(data));
export const discardIconPack = createServerFn({ method: 'POST' })
  .validator(getPluginInput('discardPack'))
  .handler(({ data }) => getOperations().plugins.discardPack(data));
export const changePlugin = createServerFn({ method: 'POST' })
  .validator(getPluginInput('change'))
  .handler(({ data }) => getOperations().plugins.change(data));
export const deletePlugin = createServerFn({ method: 'POST' })
  .validator(getPluginInput('delete'))
  .handler(({ data }) => getOperations().plugins.delete(data));
export const listFonts = createServerFn({ method: 'GET' })
  .validator(getFontInput('list'))
  .handler(({ data }) => getOperations().fonts.list(data));
export const listIcons = createServerFn({ method: 'GET' })
  .validator(getIconInput('list'))
  .handler(({ data }) => getOperations().icons.list(data));
export const readIcons = createServerFn({ method: 'GET' })
  .validator(getIconInput('read'))
  .handler(({ data }) => getOperations().icons.read(data));
export const listCollections = createServerFn({ method: 'GET' })
  .validator(getCollectionInput('list'))
  .handler(({ data }) => getOperations().collections.list(data));
export const updateSites = createServerFn({ method: 'POST' })
  .validator(getCollectionInput('updateSites'))
  .handler(({ data }) => getOperations().collections.updateSites(data));
export const getDataActivity = createServerFn({ method: 'GET' })
  .validator(getCollectionInput('activity'))
  .handler(({ data }) => getOperations().collections.activity(data));
export const createCollection = createServerFn({ method: 'POST' })
  .validator(getCollectionInput('create'))
  .handler(({ data }) => getOperations().collections.create(data));
export const saveCollection = createServerFn({ method: 'POST' })
  .validator(getCollectionInput('save'))
  .handler(({ data }) => getOperations().collections.save(data));
export const previewCollectionFields = createServerFn({ method: 'POST' })
  .validator(getCollectionInput('preview'))
  .handler(({ data }) => getOperations().collections.preview(data));
export const eraseCollectionField = createServerFn({ method: 'POST' })
  .validator(getCollectionInput('eraseField'))
  .handler(({ data }) => getOperations().collections.eraseField(data));
export const deleteCollection = createServerFn({ method: 'POST' })
  .validator(getCollectionInput('delete'))
  .handler(({ data }) => getOperations().collections.delete(data));
export const listItems = createServerFn({ method: 'GET' })
  .validator(getItemInput('list'))
  .handler(({ data }) => getOperations().items.list(data));
export const getItem = createServerFn({ method: 'GET' })
  .validator(getItemInput('get'))
  .handler(({ data }) => getOperations().items.get(data));
export const createItem = createServerFn({ method: 'POST' })
  .validator(getItemInput('create'))
  .handler(({ data }) => getOperations().items.create(data));
export const saveItem = createServerFn({ method: 'POST' })
  .validator(getItemInput('save'))
  .handler(({ data }) => getOperations().items.save(data));
export const publishItem = createServerFn({ method: 'POST' })
  .validator(getItemInput('publish'))
  .handler(({ data }) => getOperations().items.publish(data));
export const unpublishItem = createServerFn({ method: 'POST' })
  .validator(getItemInput('unpublish'))
  .handler(({ data }) => getOperations().items.unpublish(data));
export const deleteItem = createServerFn({ method: 'POST' })
  .validator(getItemInput('delete'))
  .handler(({ data }) => getOperations().items.delete(data));
export const deleteItems = createServerFn({ method: 'POST' })
  .validator(getItemInput('deleteMany'))
  .handler(({ data }) => getOperations().items.deleteMany(data));
export const addSampleItems = createServerFn({ method: 'POST' })
  .validator(getItemInput('sample'))
  .handler(({ data }) => getOperations().items.sample(data));
export const copyLiveItems = createServerFn({ method: 'POST' })
  .validator(getItemInput('copy'))
  .handler(({ data }) => getOperations().items.copy(data));
export const askValueSource = createServerFn({ method: 'POST' })
  .validator(getSourceInput('ask'))
  .handler(({ data }) => getOperations().sources.ask(data));
export const previewQuery = createServerFn({ method: 'POST' })
  .validator(getQueryInput('preview'))
  .handler(({ data }) => getOperations().queries.preview(data));
export const getVariables = createServerFn({ method: 'GET' })
  .validator(getVariablesInput('get'))
  .handler(({ data }) => getOperations().variables.get(data));
export const saveVariables = createServerFn({ method: 'POST' })
  .validator(getVariablesInput('save'))
  .handler(({ data }) => getOperations().variables.save(data));
export const getComponents = createServerFn({ method: 'GET' })
  .validator(getComponentsInput('get'))
  .handler(({ data }) => getOperations().components.get(data));
export const saveComponents = createServerFn({ method: 'POST' })
  .validator(getComponentsInput('save'))
  .handler(({ data }) => getOperations().components.save(data));
export const saveAppearance = createServerFn({ method: 'POST' })
  .validator(getAppearanceInput('save'))
  .handler(({ data }) => getOperations().appearance.save(data));

export const getSession = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().session.get(),
);

export const getFeedbackAccess = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().feedback.getAccess(),
);

export const listWorkspaces = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().workspaces.list(),
);

export const listApplications = createServerFn({ method: 'GET' }).handler(() =>
  getOperations().applications.list(),
);

export const searchWorkspaceSettings = createServerFn({ method: 'GET' })
  .validator(getWorkspaceInput('search'))
  .handler(({ data }) => getOperations().workspaces.search(data));

export const searchApplicationSettings = createServerFn({ method: 'GET' })
  .validator(getApplicationInput('search'))
  .handler(({ data }) => getOperations().applications.search(data));

export const setWorkspaceCanvasView = createServerFn({ method: 'POST' })
  .validator(getWorkspaceInput('canvasView'))
  .handler(({ data }) => getOperations().workspaces.canvasView(data));
export const setWorkspaceLinkTarget = createServerFn({ method: 'POST' })
  .validator(getWorkspaceInput('linkTarget'))
  .handler(({ data }) => getOperations().workspaces.linkTarget(data));
export const saveWorkspace = createServerFn({ method: 'POST' })
  .validator(getWorkspaceInput('save'))
  .handler(({ data }) => getOperations().workspaces.save(data));

export const deleteWorkspace = createServerFn({ method: 'POST' })
  .validator(getWorkspaceInput('delete'))
  .handler(({ data }) => getOperations().workspaces.delete(data));

export const listLimits = createServerFn({ method: 'GET' })
  .validator(getApplicationInput('limits'))
  .handler(({ data }) => getOperations().applications.limits(data));
export const saveApplication = createServerFn({ method: 'POST' })
  .validator(getApplicationInput('save'))
  .handler(({ data }) => getOperations().applications.save(data));

export const setApplicationIconSource = createServerFn({ method: 'POST' })
  .validator(getApplicationInput('setIconSource'))
  .handler(({ data }) => getOperations().applications.setIconSource(data));

export const setApplicationMonogram = createServerFn({ method: 'POST' })
  .validator(getApplicationInput('setMonogram'))
  .handler(({ data }) => getOperations().applications.setMonogram(data));

export const inviteToProject = createServerFn({ method: 'POST' })
  .validator(getInvitationInput('create'))
  .handler(({ data }) => getOperations().invitations.create(data));

// POST keeps the token out of server-function URLs.
export const getInvitation = createServerFn({ method: 'POST' })
  .validator(getInvitationInput('get'))
  .handler(({ data }) => getOperations().invitations.get(data));

export const acceptInvitation = createServerFn({ method: 'POST' })
  .validator(getInvitationInput('accept'))
  .handler(({ data }) => getOperations().invitations.accept(data));

export const listWorkspaceMembers = createServerFn({ method: 'GET' })
  .validator(getMemberInput('list'))
  .handler(({ data }) => getOperations().members.list(data));

export const removeWorkspaceMember = createServerFn({ method: 'POST' })
  .validator(getMemberInput('remove'))
  .handler(({ data }) => getOperations().members.remove(data));

export const listApplicationAccess = createServerFn({ method: 'GET' })
  .validator(getApplicationAccessInput('list'))
  .handler(({ data }) => getOperations().applicationAccess.list(data));

export const revokeApplicationAccess = createServerFn({ method: 'POST' })
  .validator(getApplicationAccessInput('revoke'))
  .handler(({ data }) => getOperations().applicationAccess.revoke(data));

export const changeApplicationRole = createServerFn({ method: 'POST' })
  .validator(getApplicationAccessInput('role'))
  .handler(({ data }) => getOperations().applicationAccess.role(data));
