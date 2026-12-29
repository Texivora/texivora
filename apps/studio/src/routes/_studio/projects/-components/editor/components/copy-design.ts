import { useQueryClient } from '@tanstack/react-query';
import type { Component, PageDocument } from '@texivora/kernel';
import { dequal } from 'dequal';
import { createContext, useEffect, useEffectEvent } from 'react';
import { useStudioTabs } from '../../../../-components/tabs/state';
import { notify } from '../../../../-utils/notify';
import {
  type ComponentDraft,
  readProjectSession,
  useProjectSession,
} from '../../../../-utils/studio-session';
import { syncProps } from '../../../-utils/component-props';
import {
  StaleComponentError,
  saveComponentDesign,
} from '../../../-utils/components';
import type { ComponentVersion } from '../../../-utils/history';
import { onFlushAutosave } from '../autosave';

type CopyDesign = ReturnType<typeof useCopyDesign>;

/** The component edited through one of its copies on the page. */
export const CopyDesignContext = createContext<CopyDesign | null>(null);

const noDrafts: Readonly<Record<string, ComponentDraft>> = {};

// Saves that are running, by draft, so split panes never save one twice.
const saving = new Map<string, Promise<void>>();

function isChanged({ loaded, current }: ComponentDraft) {
  return (
    !dequal(loaded.design, current.design) ||
    !dequal(loaded.props, current.props)
  );
}

/**
 * Edits components through copies of them on a page. Changes show in every
 * copy at once. They save when another element is chosen or the page closes,
 * and with the page; with autosave on, also shortly after they pause. Until
 * then they are drafts of this browser tab, so a reload keeps them.
 */
export function useCopyDesign({
  projectId,
  components,
  componentId,
  copyId,
  autosaves,
  allows,
  record,
}: {
  projectId: string;
  /** The project's components, as saved. */
  components: readonly Component[];
  /** The selected copy's component. */
  componentId: string | undefined;
  copyId: string | undefined;
  autosaves: boolean;
  /** Whether the component may become this, or says why it may not. */
  allows: (changed: Component) => boolean;
  /** Hears what each change replaces, as a step to undo. */
  record: (replaced: ComponentVersion) => void;
}) {
  const client = useQueryClient();
  const tabs = useStudioTabs();
  const drafts = useProjectSession(projectId, 'components') ?? noDrafts;
  const saved = components.find((item) => item.id === componentId);
  const held = saved && drafts[saved.id];
  const component = held?.current ?? saved;

  function readDrafts() {
    return readProjectSession(projectId).components ?? noDrafts;
  }

  /** A component as it is now, with its unsaved changes. */
  function latest(id: string | undefined) {
    return (
      (id && readDrafts()[id]?.current) ||
      components.find((item) => item.id === id)
    );
  }

  function put(id: string, next: ComponentDraft) {
    // While a save runs, going back to what was loaded is itself a change.
    const kept = isChanged(next) || saving.has(`${projectId}/${id}`);

    tabs.setComponentDraft(projectId, id, kept ? next : undefined);
  }

  function change(
    id: string | undefined,
    next: Partial<Pick<Component, 'design' | 'props'>>,
  ) {
    const from = components.find((item) => item.id === id);
    const draft =
      (id && readDrafts()[id]) || (from && { loaded: from, current: from });

    if (id && draft) {
      put(id, { ...draft, current: { ...draft.current, ...next } });
    }
  }

  /** Changes the component, as one step to undo. */
  function edit(next: Partial<Pick<Component, 'design' | 'props'>>) {
    const replaced = latest(componentId);

    if (!replaced || dequal({ ...replaced, ...next }, replaced)) {
      return true;
    }

    if (!allows({ ...replaced, ...next })) {
      return false;
    }

    record(replaced);
    change(componentId, next);

    return true;
  }

  function commit(design: PageDocument) {
    return edit({ design });
  }

  async function persist(id: string, left: ComponentDraft, quiet: boolean) {
    const { loaded, current } = left;
    const { components } = await saveComponentDesign(
      client,
      projectId,
      id,
      { name: loaded.name, ...syncProps(current.design, current.props) },
      { name: loaded.name, design: loaded.design, props: loaded.props },
      quiet,
    );
    const stored = components.components.find((item) => item.id === id);
    const now = readDrafts()[id];

    // Edits made meanwhile stay, over what is saved now.
    tabs.setComponentDraft(
      projectId,
      id,
      stored && now && now.current !== current
        ? { loaded: stored, current: now.current }
        : undefined,
    );
  }

  async function saveOne(id: string, quiet: boolean) {
    const key = `${projectId}/${id}`;

    while (saving.has(key)) {
      await saving.get(key)?.catch(() => undefined);
    }

    const left = readDrafts()[id];

    if (!left) {
      return;
    }

    if (!isChanged(left)) {
      tabs.setComponentDraft(projectId, id, undefined);

      return;
    }

    const work = persist(id, left, quiet).finally(() => saving.delete(key));
    saving.set(key, work);
    await work;
  }

  /** Saves what is not saved yet. Throws when it cannot. */
  async function save(quiet = false) {
    // One at a time, as they are saved in one document.
    for (const id of Object.keys(readDrafts())) {
      await saveOne(id, quiet);
    }
  }

  /** Saves, saying so when it cannot. Resolves to whether all is saved. */
  async function flush(quiet = false) {
    let complete = true;

    for (const id of Object.keys(readDrafts())) {
      try {
        await saveOne(id, quiet);
      } catch (cause) {
        complete = false;

        // A component changed elsewhere never takes these edits.
        if (cause instanceof StaleComponentError) {
          tabs.setComponentDraft(projectId, id, undefined);
        }

        notify.error(
          'Component not saved',
          cause instanceof Error ? cause.message : 'Try the change again.',
        );
      }
    }

    return complete;
  }

  const leave = useEffectEvent((quiet: boolean) => flush(quiet));
  const id = saved?.id;

  useEffect(() => {
    if (id) {
      return () => void leave(false);
    }

    return undefined;
  }, [id]);

  useEffect(() => {
    if (!autosaves || drafts === noDrafts) {
      return;
    }

    const timer = setTimeout(() => void leave(true), 1000);

    return () => clearTimeout(timer);
  }, [autosaves, drafts]);

  useEffect(
    () => (autosaves ? onFlushAutosave(() => leave(true)) : undefined),
    [autosaves],
  );

  return {
    /** The copy it is edited through. */
    copyId,
    /** The component with its unsaved changes. */
    component,
    /** The component as saved. */
    saved: held?.loaded ?? saved,
    /** Every component with unsaved changes, by ID. */
    drafts,
    /** The component now, for work between renders. */
    latest: () => latest(componentId),
    dirty: Object.values(drafts).some(isChanged),
    edit,
    commit,
    /** A component's design and props now, to come back to. */
    version: (id: string): ComponentVersion | undefined => latest(id),
    /** Puts a component back as it was, selected or not. */
    restore: ({ id, design, props }: ComponentVersion) =>
      change(id, { design, props }),
    save,
    flush,
  };
}
