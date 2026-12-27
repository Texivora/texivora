import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@texivora/ui/components/tabs';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useProjectPermission } from '../../../../-hooks/project-access';
import { pluginsSearch } from '../../../../-utils/plugins';
import { OpenPacks } from './open-packs';
import { UploadPack } from './upload-pack';

const pluginsRoute = getRouteApi('/_studio/projects/$projectId/plugins');

const sources = [
  { add: 'icons', label: 'Open packs' },
  { add: 'files', label: 'Your own files' },
] as const;

/** Adds icon packs to the workspace, for its owner. */
export function AddIconPack() {
  const { add } = pluginsRoute.useSearch();
  const navigate = useNavigate();
  const canManage = useProjectPermission('manage');
  const [adding, setAdding] = useState(false);

  if (!canManage) {
    return null;
  }

  function show(source: typeof add, replace = true) {
    void navigate({
      to: '.',
      replace,
      resetScroll: false,
      search: (previous) => ({ ...previous, add: source }),
    });
  }

  return (
    <>
      <Button
        size='sm'
        variant='outline'
        className='cursor-pointer'
        onClick={() => show('icons', false)}
      >
        <Plus />
        Add icon pack
      </Button>
      {/* The browser does the work, so it can't be closed until it is done. */}
      <Dialog
        open={add !== undefined}
        onOpenChange={(open) => !adding && !open && show(undefined)}
      >
        <DialogContent className='flex h-[80vh] flex-col sm:max-w-2xl'>
          <DialogHeader>
            <DialogTitle>Add an icon pack</DialogTitle>
            <DialogDescription>
              All projects in this workspace can install the packs you add.
            </DialogDescription>
          </DialogHeader>
          <Tabs
            value={add ?? 'icons'}
            onValueChange={(value) =>
              show(pluginsSearch.parse({ add: value }).add)
            }
            className='min-h-0 flex-1'
          >
            <TabsList>
              {sources.map((source) => (
                <TabsTrigger
                  key={source.add}
                  value={source.add}
                  disabled={adding}
                >
                  {source.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent
              value='icons'
              className='flex min-h-0 flex-1 flex-col gap-4'
            >
              <OpenPacks onAddingChange={setAdding} />
            </TabsContent>
            <TabsContent
              value='files'
              className='min-h-0 flex-1 overflow-y-auto'
            >
              <UploadPack onAddingChange={setAdding} />
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
    </>
  );
}
