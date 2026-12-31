import { useHotkey } from '@tanstack/react-hotkeys';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  useResizableGroupRef,
} from '@texivora/ui/components/resizable';
import { cn } from '@texivora/ui/lib/utils';
import { animate, useReducedMotion } from 'motion/react';
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { hasOpenDialog, studioKeys } from '../../../-utils/keybindings';
import { useProjectPermission } from '../../-hooks/project-access';
import { QueryDockTabbedContext, useQueryDock } from '../../-hooks/query-dock';
import { QueryView } from './query-view';
import { VariableQueryView } from './variable-query-view';

/**
 * The Data screen with the query dock below it, for those who can design.
 * Everyone else gets the screen alone, whatever the URL asks: no dock, no
 * shortcut and no word of either.
 */
export function QueryWorkbench({ children }: { children: ReactNode }) {
  const canEditData = useProjectPermission('editor.editData');

  if (!canEditData) {
    return (
      <div className='relative flex min-h-0 flex-1 flex-col'>{children}</div>
    );
  }

  return (
    <DockedWorkbench shortcut panel={<DataDockPanel />}>
      {children}
    </DockedWorkbench>
  );
}

/** The Data screen's dock: a variable's query, or the query being tried. */
function DataDockPanel() {
  const dock = useQueryDock();

  return dock.variable ? <VariableQueryView /> : <QueryView />;
}

/**
 * A page editor's canvas with a panel docked below it, such as a variable's
 * query. It covers the canvas only, so the sidebars beside it stay where they
 * are. It opens from what it is about, so it has no shortcut of its own. Where
 * the inspector is stacked under the canvas, the panel is a tab beside it
 * instead (`docked` false).
 */
export function EditorWorkbench({
  docked,
  panel,
  children,
}: {
  docked: boolean;
  panel: ReactNode;
  children: ReactNode;
}) {
  if (!docked) {
    return (
      <div className='relative flex min-h-0 min-w-0 flex-col'>{children}</div>
    );
  }

  return (
    <DockedWorkbench shortcut={false} panel={panel}>
      {children}
    </DockedWorkbench>
  );
}

/**
 * Holds a docked panel inside the page editor's form. Enter in its fields does not
 * submit the page, and the page's submit handler ignores its buttons
 * (`data-query-workbench`), so working in it never saves the page.
 * Tabbed, it cannot be maximized.
 */
export function QueryWorkbenchSection({
  tabbed = false,
  children,
}: {
  tabbed?: boolean;
  children: ReactNode;
}) {
  const { value } = useQueryDock();

  function keepFromForm(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault();
    }
  }

  return (
    <QueryDockTabbedContext value={tabbed}>
      <section
        aria-label={value ? 'Value' : 'Query workbench'}
        data-query-workbench=''
        className='flex h-full min-h-0 flex-col bg-background'
        onKeyDown={keepFromForm}
      >
        {children}
      </section>
    </QueryDockTabbedContext>
  );
}

/** Persistent panels animate through the resizer's own layout API. */
function DockedWorkbench({
  children,
  panel,
  shortcut,
}: {
  children: ReactNode;
  panel: ReactNode;
  shortcut: boolean;
}) {
  const dock = useQueryDock();
  const group = useResizableGroupRef();
  const reducedMotion = useReducedMotion();
  const [queryHeight, setQueryHeight] = useState(50);
  const [present, setPresent] = useState(dock.open);
  const height = useRef(dock.open ? (dock.full ? 100 : queryHeight) : 0);
  const [initialLayout] = useState(() => ({
    'data-content': 100 - height.current,
    'query-dock': height.current,
  }));
  const target = dock.open ? (dock.full ? 100 : queryHeight) : 0;

  useHotkey(
    studioKeys.queryPanel,
    () => {
      if (!hasOpenDialog()) {
        dock.toggle();
      }
    },
    { ignoreInputs: false, preventDefault: true, enabled: shortcut },
  );

  useEffect(() => {
    if (dock.open) {
      setPresent(true);
    }

    const animation = animate(height.current, target, {
      duration: reducedMotion ? 0 : 0.28,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (value) => {
        height.current = value;
        group.current?.setLayout({
          'data-content': 100 - value,
          'query-dock': value,
        });
      },
      onComplete: () => {
        if (!dock.open) {
          setPresent(false);
        }
      },
    });

    return () => animation.stop();
  }, [dock.open, target, group, reducedMotion]);

  return (
    <ResizablePanelGroup
      groupRef={group}
      orientation='vertical'
      className='relative min-h-0 flex-1'
      defaultLayout={initialLayout}
      onLayoutChanged={(layout, meta) => {
        const value = layout['query-dock'];

        if (
          dock.open &&
          !dock.full &&
          meta.isUserInteraction &&
          value !== undefined
        ) {
          const bounded = Math.max(20, Math.min(80, value));
          height.current = value;
          setQueryHeight(bounded);
        }
      }}
    >
      <ResizablePanel
        id='data-content'
        minSize='0%'
        inert={dock.full}
        className='flex min-h-0 flex-col'
      >
        {children}
      </ResizablePanel>
      <ResizableHandle
        aria-label='Resize query dock'
        withHandle
        disabled={!dock.open || dock.full}
        className={cn(
          (!present || dock.full) && 'pointer-events-none invisible',
        )}
      />
      <ResizablePanel
        id='query-dock'
        minSize='0%'
        className='overflow-hidden'
        inert={!dock.open}
      >
        {present && <QueryWorkbenchSection>{panel}</QueryWorkbenchSection>}
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
