import {
  getRouteApi,
  useMatch,
  useNavigate,
  useSearch,
} from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@texivora/ui/components/resizable';
import { cn } from '@texivora/ui/lib/utils';
import { Maximize2, Minimize2, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { QueryView } from './query-view';
import { VariableQueryView } from './variable-query-view';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** A query dock that makes room above itself and maximizes below Studio tabs. */
export function QueryWorkbench({ children }: { children: ReactNode }) {
  const { projectId } = projectRoute.useParams();
  const { queryDock, queryHeight } = useSearch({ strict: false });
  const navigate = useNavigate();
  const scratch = useMatch({
    from: '/_studio/projects/$projectId/data/query',
    shouldThrow: false,
  });
  const variable = useMatch({
    from: '/_studio/projects/$projectId/data/variables/$variableId',
    shouldThrow: false,
  });
  const open = Boolean(queryDock || scratch || variable);
  const full = queryDock === 'full';

  function close() {
    if (scratch || variable) {
      void navigate({
        to: '/projects/$projectId/data',
        from: '/projects/$projectId/data',
        params: { projectId },
        search: (previous) => ({
          ...previous,
          queryDock: undefined,
          step: undefined,
        }),
      });
    } else {
      void navigate({
        to: '.',
        search: (previous) => ({ ...previous, queryDock: undefined }),
      });
    }
  }

  return (
    <ResizablePanelGroup
      orientation='vertical'
      className='relative min-h-0 flex-1'
      onLayoutChanged={(layout, meta) => {
        const height = layout['query-dock'];

        if (open && !full && meta.isUserInteraction && height !== undefined) {
          void navigate({
            to: '.',
            replace: true,
            resetScroll: false,
            search: (previous) => ({
              ...previous,
              queryHeight: Math.max(
                20,
                Math.min(80, Math.round(height * 100) / 100),
              ),
            }),
          });
        }
      }}
    >
      <ResizablePanel
        id='data-content'
        defaultSize={`${open ? 100 - (queryHeight ?? 50) : 100}%`}
        minSize='20%'
        inert={full}
        className={cn('flex min-h-0 flex-col', full && 'invisible')}
      >
        {children}
      </ResizablePanel>
      {open && (
        <ResizableHandle
          aria-label='Resize query dock'
          withHandle
          className={cn(full && 'invisible')}
        />
      )}
      {open && (
        <ResizablePanel
          id='query-dock'
          defaultSize={`${queryHeight ?? 50}%`}
          minSize='20%'
          maxSize='80%'
          style={{ overflow: 'visible', position: 'static' }}
        >
          <section
            aria-label='Query workbench'
            className={cn(
              'flex min-h-0 flex-col bg-background',
              full ? 'absolute inset-0 z-20' : 'h-full',
            )}
          >
            <div className='flex h-8 shrink-0 items-center justify-end gap-1 border-b px-2'>
              <Button
                type='button'
                size='icon-xs'
                variant='ghost'
                aria-label={full ? 'Restore query dock' : 'Maximize query dock'}
                onClick={() =>
                  void navigate({
                    to: '.',
                    resetScroll: false,
                    search: (previous) => ({
                      ...previous,
                      queryDock: full ? 'open' : 'full',
                    }),
                  })
                }
              >
                {full ? <Minimize2 /> : <Maximize2 />}
              </Button>
              <Button
                type='button'
                size='icon-xs'
                variant='ghost'
                aria-label='Close query dock'
                onClick={close}
              >
                <X />
              </Button>
            </div>
            {variable ? <VariableQueryView /> : <QueryView />}
          </section>
        </ResizablePanel>
      )}
    </ResizablePanelGroup>
  );
}
