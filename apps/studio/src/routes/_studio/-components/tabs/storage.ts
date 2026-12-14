import { z } from 'zod';

// The `texivora-` prefix lets account cleanup remove it on sign-out.
const storageKey = 'texivora-studio-tabs';
const studioTab = z.object({
  id: z.string().regex(/^[a-zA-Z0-9-]{1,64}$/),
  href: z.string().startsWith('/').max(4096),
});
const storedTabs = z.object({
  tabs: z.array(studioTab).max(100),
  current: z.string().optional(),
  /** The tab that showed each browser history entry, by entry key. */
  entries: z.record(z.string().max(64), z.string().max(64)).optional(),
});

export type StudioTab = z.infer<typeof studioTab>;
export type StoredTabs = z.infer<typeof storedTabs>;

/** The tabs this browser tab had open before it reloaded. */
export function readStoredTabs() {
  try {
    const parsed = storedTabs.safeParse(
      JSON.parse(window.sessionStorage.getItem(storageKey) ?? 'null'),
    );

    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function storeTabs(tabs: StoredTabs) {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(tabs));
  } catch {
    // Storage is blocked or full; tabs last until the page reloads.
  }
}

/** The most history entries whose tabs are remembered. */
export const maxEntries = 200;

export function createTabId() {
  return crypto.randomUUID();
}
