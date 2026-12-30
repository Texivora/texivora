import {
  component,
  type ProjectTheme,
  pageDocument,
  variableInput,
} from '@texivora/kernel';
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { onAccountCleared } from '../../../lib/account';

// The `texivora-` prefix lets account cleanup remove it on sign-out.
const storageKey = 'texivora-studio-session';
/**
 * The selected elements. One inside a copy has both their IDs, joined. A
 * selection that cannot be read is forgotten, never the drafts beside it.
 */
const selection = z
  .array(z.string().regex(/^[a-zA-Z0-9_-]{1,200}$/))
  .max(100)
  .optional()
  .catch(undefined);
const zoom = z.number().min(0.05).max(4);
const pageValues = z.object({
  name: z.string(),
  document: pageDocument,
  slug: z.string(),
});
const pageDraft = z.object({
  values: pageValues,
  baseline: pageValues,
  revision: z.number(),
  hiddenVersion: z.string().optional(),
  selection,
});
const pageSession = z.object({
  /** The selected elements, the last one being the one inspected. */
  selection,
  zoom: zoom.optional(),
  /** Unsaved changes, kept while switching tabs and across reloads. */
  draft: pageDraft.optional(),
  /** Where the page's board sits in the overview. */
  board: z.object({ x: z.number(), y: z.number() }).optional(),
});
const draftToken = { id: z.string(), name: z.string() };
/**
 * A theme as the editor holds it, which can be mid-edit: a color being typed
 * or a name left empty. Saving validates it; a reload must not drop it.
 */
const themeDraftValues = z
  .object({
    version: z.literal(1),
    colorScheme: z.enum(['light', 'dark', 'system']),
    colors: z.array(
      z.object({
        ...draftToken,
        role: z.string().optional(),
        light: z.string(),
        dark: z.string(),
      }),
    ),
    spacing: z.array(z.object({ ...draftToken, value: z.number() })),
    radii: z.array(
      z.object({
        ...draftToken,
        role: z.string().optional(),
        value: z.number(),
      }),
    ),
    textStyles: z.array(
      z.object({
        ...draftToken,
        role: z.string().optional(),
        fontFamily: z.string(),
        fontSize: z.number(),
        fontWeight: z.string(),
        lineHeight: z.number(),
        letterSpacing: z.number(),
      }),
    ),
  })
  // The editor's values have the theme's shape; their contents are checked
  // when the theme is saved.
  .transform((values) => values as ProjectTheme);
const themeDraft = z.object({
  values: themeDraftValues,
  /** The saved revision the draft started from. */
  revision: z.number(),
  /** What an agent proposed, if the draft has something of it. */
  proposalId: z.string().optional(),
});
/**
 * A variable's query being edited: the SQL as written and the SQL applied,
 * which canvases show. Saving stores it in the project's variables.
 */
const variableDraft = z.object({
  sql: z.string(),
  applied: z.string(),
  /** The saved source this edit started from, for concurrent-edit checks. */
  baseline: z.string().optional(),
  /** Where each parameter of the query gets its value, by name. */
  inputs: z.record(z.string(), variableInput).optional(),
});
/** A component edited through its copies on a page, not saved yet. */
const componentDraft = z.object({
  /** The component as it was loaded, which saving checks against. */
  loaded: component,
  current: component,
});
const projectSession = z.object({
  explorer: z.record(z.string(), z.boolean()).optional(),
  liveEditing: z.boolean().optional(),
  sidebar: z.boolean().optional(),
  /**
   * Unsaved theme changes. Canvases in every pane show them. A draft that
   * no longer validates is dropped instead of the whole session.
   */
  theme: themeDraft.optional().catch(undefined),
  /** Unsaved variable queries, by variable ID. */
  variables: z.record(z.string(), variableDraft).optional().catch(undefined),
  /** Components with unsaved changes made through their copies, by ID. */
  components: z.record(z.string(), componentDraft).optional().catch(undefined),
  pages: z.record(z.string(), pageSession).default({}),
  /** The zoom of each split pane, by Studio tab and pane position. */
  paneZoom: z.record(z.string(), zoom).optional(),
});
const studioSession = z.object({
  projects: z.record(z.string(), projectSession).default({}),
});

export type PageDraft = z.infer<typeof pageDraft>;
export type ThemeDraft = z.infer<typeof themeDraft>;
export type VariableDraft = z.infer<typeof variableDraft>;
export type ComponentDraft = z.infer<typeof componentDraft>;
export type PageSession = z.infer<typeof pageSession>;
export type ProjectSession = z.infer<typeof projectSession>;
type StudioSession = z.infer<typeof studioSession>;
/** Fields to change on a page; undefined forgets a field. */
type PageSessionChange = {
  [Key in keyof PageSession]?: PageSession[Key] | undefined;
};

const listeners = new Set<() => void>();
const emptyPage: PageSession = {};
const emptyProject: ProjectSession = { pages: {} };
// The parsed session, kept so snapshots stay the same object between writes.
// It also holds the session when storage is blocked, until the page reloads.
let cached: StudioSession | undefined;

function read(): StudioSession {
  if (cached) {
    return cached;
  }

  let stored: unknown;

  try {
    stored = JSON.parse(window.sessionStorage.getItem(storageKey) ?? '{}');
  } catch {
    stored = {};
  }

  const parsed = studioSession.safeParse(stored);
  cached = parsed.success ? parsed.data : { projects: {} };

  return cached;
}

function write(next: StudioSession) {
  cached = next;

  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    // Storage is blocked or full; the cached session lasts until reload.
  }

  notify();
}

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

// Signing out or switching accounts forgets the in-memory copy as well.
onAccountCleared(() => {
  cached = { projects: {} };
  notify();
});

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

export function readProjectSession(projectId: string) {
  return read().projects[projectId] ?? emptyProject;
}

export function readPageSession(projectId: string, pageId: string) {
  return readProjectSession(projectId).pages[pageId] ?? emptyPage;
}

/** Changes what this browser tab remembers about a project. */
export function updateProjectSession(
  projectId: string,
  change: (project: ProjectSession) => ProjectSession,
) {
  const session = read();

  write({
    ...session,
    projects: {
      ...session.projects,
      [projectId]: change(readProjectSession(projectId)),
    },
  });
}

/**
 * Changes what this browser tab remembers about one page. Fields set to
 * undefined are forgotten.
 */
export function updatePageSession(
  projectId: string,
  pageId: string,
  change: PageSessionChange,
) {
  updateProjectSession(projectId, (project) => {
    const next: Record<string, unknown> = {
      ...project.pages[pageId],
      ...change,
    };

    for (const [key, value] of Object.entries(next)) {
      if (value === undefined) {
        delete next[key];
      }
    }

    return {
      ...project,
      pages: { ...project.pages, [pageId]: next as PageSession },
    };
  });
}

/**
 * Keeps the zoom of one split pane, so a page shown twice zooms apart.
 * Undefined forgets it, fitting the page again.
 */
export function updatePaneZoom(
  projectId: string,
  paneId: string,
  next: number | undefined,
) {
  updateProjectSession(projectId, (project) => {
    const { [paneId]: _previous, ...paneZoom } = project.paneZoom ?? {};

    return {
      ...project,
      paneZoom: next === undefined ? paneZoom : { ...paneZoom, [paneId]: next },
    };
  });
}

/** Keeps or, with undefined, forgets the project's unsaved theme. */
export function updateThemeDraft(
  projectId: string,
  draft: ThemeDraft | undefined,
) {
  updateProjectSession(projectId, ({ theme: _previous, ...project }) =>
    draft ? { ...project, theme: draft } : project,
  );
}

/** Keeps or, with undefined, forgets a variable's unsaved query. */
export function updateVariableDraft(
  projectId: string,
  variableId: string,
  draft: VariableDraft | undefined,
) {
  updateProjectSession(projectId, (project) => {
    const { [variableId]: _previous, ...variables } = project.variables ?? {};

    return {
      ...project,
      variables: draft ? { ...variables, [variableId]: draft } : variables,
    };
  });
}

/** Keeps or, with undefined, forgets a component's unsaved changes. */
export function updateComponentDraft(
  projectId: string,
  componentId: string,
  draft: ComponentDraft | undefined,
) {
  updateProjectSession(projectId, (project) => {
    const { [componentId]: _previous, ...components } =
      project.components ?? {};

    return {
      ...project,
      components: draft ? { ...components, [componentId]: draft } : components,
    };
  });
}

/** Forgets a project's unsaved drafts and selections, as closing it does. */
export function forgetProject(projectId: string) {
  const session = read();
  const { [projectId]: _forgotten, ...projects } = session.projects;

  write({ ...session, projects });
}

/** Forgets every project, as closing all tabs does. */
export function forgetAllProjects() {
  write({ projects: {} });
}

/**
 * Every page of every project with unsaved changes, as `project/page`,
 * every unsaved theme, as `project/theme`, every unsaved variable query, as
 * `project/variables/variable`, and every component changed through a copy,
 * as `project/components/component`.
 */
export function draftKeys() {
  return Object.entries(read().projects).flatMap(([projectId, project]) => [
    ...Object.entries(project.pages)
      .filter(([, page]) => page.draft)
      .map(([pageId]) => `${projectId}/${pageId}`),
    ...(project.theme ? [themeDraftKey(projectId)] : []),
    ...Object.keys(project.variables ?? {}).map((variableId) =>
      variableDraftKey(projectId, variableId),
    ),
    ...Object.keys(project.components ?? {}).map((componentId) =>
      componentDraftKey(projectId, componentId),
    ),
  ]);
}

/** The draft key of a variable's unsaved query. */
export function variableDraftKey(projectId: string, variableId: string) {
  return `${projectId}/variables/${variableId}`;
}

/** The draft key of a component's unsaved changes. */
export function componentDraftKey(projectId: string, componentId: string) {
  return `${projectId}/components/${componentId}`;
}

/** The draft key of a project's unsaved theme. */
export function themeDraftKey(projectId: string) {
  return `${projectId}/theme`;
}

/**
 * One thing this browser tab remembers about a project. A component hears of
 * changes to that alone, as drafts are written with every key pressed.
 */
export function useProjectSession<Key extends keyof ProjectSession>(
  projectId: string | undefined,
  key: Key,
): ProjectSession[Key] | undefined {
  return useSyncExternalStore(
    subscribe,
    () => (projectId ? readProjectSession(projectId)[key] : undefined),
    () => undefined,
  );
}

/** One thing this browser tab remembers about a page, as for a project. */
export function usePageSession<Key extends keyof PageSession>(
  projectId: string,
  pageId: string,
  key: Key,
): PageSession[Key] | undefined {
  return useSyncExternalStore(
    subscribe,
    () => readPageSession(projectId, pageId)[key],
    () => undefined,
  );
}
