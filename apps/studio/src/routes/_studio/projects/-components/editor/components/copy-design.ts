import { useQueryClient } from '@tanstack/react-query';
import type { Component, PageDocument } from '@texivora/kernel';
import { dequal } from 'dequal';
import {
  createContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { notify } from '../../../../-utils/notify';
import { syncProps } from '../../../-utils/component-props';
import {
  StaleComponentError,
  saveComponentDesign,
} from '../../../-utils/components';
import {
  emptyHistory,
  type PageHistory,
  recordChange,
  redoChange,
  undoChange,
} from '../../../-utils/history';

type CopyDesignDraft = {
  /** The component as it was loaded, which saving checks against. */
  loaded: Component;
  current: Component;
};

type CopyDesign = ReturnType<typeof useCopyDesign>;

/** The component edited through one of its copies on the page. */
export const CopyDesignContext = createContext<CopyDesign | null>(null);

function isChanged({ loaded, current }: CopyDesignDraft) {
  return (
    !dequal(loaded.design, current.design) ||
    !dequal(loaded.props, current.props)
  );
}

/**
 * Edits a component through a copy of it on a page. Changes show in every
 * copy at once. They save when another element is chosen or the page closes,
 * and with the page; with autosave on, also shortly after they pause.
 */
export function useCopyDesign({
  projectId,
  saved,
  copyId,
  autosaves,
}: {
  projectId: string;
  /** The selected copy's component, as saved. */
  saved: Component | undefined;
  copyId: string | undefined;
  autosaves: boolean;
}) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<CopyDesignDraft>();
  const [history, setHistory] = useState<{ id: string } & PageHistory>();
  const latest = useRef(draft);
  const running = useRef<Promise<void>>(undefined);
  const lastChange = useRef(0);
  const held = draft && draft.loaded.id === saved?.id ? draft : undefined;
  const component = held?.current ?? saved;
  const dirty = draft !== undefined && isChanged(draft);
  const steps = history && history.id === saved?.id ? history : emptyHistory;

  function put(next: CopyDesignDraft | undefined) {
    latest.current = next;
    setDraft(next);
  }

  function edit(change: Partial<Pick<Component, 'design' | 'props'>>) {
    if (!saved) {
      return;
    }

    const from =
      latest.current?.loaded.id === saved.id
        ? latest.current
        : { loaded: saved, current: saved };

    put({ ...from, current: { ...from.current, ...change } });
  }

  function keep(next: PageHistory) {
    if (saved) {
      setHistory({ id: saved.id, ...next });
    }
  }

  /** Changes the design, as one step to undo. */
  function commit(design: PageDocument) {
    const now = Date.now();

    if (component && now - lastChange.current > 500) {
      keep(recordChange(steps, component.design));
    }

    lastChange.current = now;
    edit({ design });

    return true;
  }

  /** Steps through the design's changes, or returns undefined with none. */
  function travel(direction: 'undo' | 'redo') {
    const result =
      component &&
      (direction === 'undo'
        ? undoChange(steps, component.design)
        : redoChange(steps, component.design));

    if (!result) {
      return undefined;
    }

    lastChange.current = 0;
    keep(result.history);
    edit({ design: result.document });

    return result.document;
  }

  async function persist(left: CopyDesignDraft, quiet: boolean) {
    const { loaded, current } = left;
    const { components } = await saveComponentDesign(
      client,
      projectId,
      loaded.id,
      { name: loaded.name, ...syncProps(current.design, current.props) },
      { name: loaded.name, design: loaded.design, props: loaded.props },
      quiet,
    );
    const stored = components.components.find((item) => item.id === loaded.id);
    const now = latest.current;

    if (now?.loaded.id === loaded.id) {
      // Edits made meanwhile stay, over what is saved now.
      put(
        !stored || now.current === current
          ? undefined
          : { loaded: stored, current: now.current },
      );
    }
  }

  /** Saves what is not saved yet. Throws when it cannot. */
  async function save(quiet = false) {
    if (running.current) {
      await running.current.catch(() => undefined);
    }

    const left = latest.current;

    if (!left || !isChanged(left)) {
      return;
    }

    const work = persist(left, quiet);
    running.current = work;

    try {
      await work;
    } finally {
      running.current = undefined;
    }
  }

  /** Saves, saying so when it cannot. Resolves to whether all is saved. */
  async function flush(quiet = false) {
    try {
      await save(quiet);

      return true;
    } catch (cause) {
      // A component changed elsewhere never takes these edits.
      if (cause instanceof StaleComponentError) {
        put(undefined);
      }

      notify.error(
        'Component not saved',
        cause instanceof Error ? cause.message : 'Try the change again.',
      );

      return false;
    }
  }

  const leave = useEffectEvent((quiet: boolean) => void flush(quiet));
  const id = saved?.id;

  useEffect(() => {
    if (id) {
      return () => leave(false);
    }

    return undefined;
  }, [id]);

  useEffect(() => {
    if (!autosaves || !draft) {
      return;
    }

    const timer = setTimeout(() => leave(true), 1000);

    return () => clearTimeout(timer);
  }, [autosaves, draft]);

  return {
    /** The copy it is edited through. */
    copyId,
    /** The component with its unsaved changes. */
    component,
    /** The component as saved. */
    saved: held?.loaded ?? saved,
    /** The component with unsaved changes, selected or not. */
    draft: draft?.current,
    /** The component now, for work between renders. */
    latest: () =>
      latest.current && latest.current.loaded.id === saved?.id
        ? latest.current.current
        : saved,
    dirty,
    canUndo: steps.past.length > 0,
    canRedo: steps.future.length > 0,
    edit,
    commit,
    travel,
    save,
    flush,
  };
}
