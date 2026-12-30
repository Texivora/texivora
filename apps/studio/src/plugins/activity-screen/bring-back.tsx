import { useMutation, useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import { Label } from '@texivora/ui/components/label';
import { Spinner } from '@texivora/ui/components/spinner';
import { Undo2 } from 'lucide-react';
import { useState } from 'react';
import { notify } from '../../routes/_studio/-utils/notify';
import { tellPublished } from '../../routes/_studio/projects/-utils/releases';
import {
  type ActivityChange,
  activityEntryQueryOptions,
  bringBackMutationOptions,
} from './entries';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const screenRoute = getRouteApi('/_studio/projects/$projectId/$screen');

type Version = 'before' | 'after';

/** What of an entry can be as it was in one version of it. */
function returnable(
  { changes, restorable }: { changes: ActivityChange[]; restorable: string[] },
  version: Version,
) {
  const missing = version === 'before' ? 'added' : 'removed';

  return changes.filter(
    ({ kind, change }) => restorable.includes(kind) && change !== missing,
  );
}

/** Has a change be again as it is shown, with others of the entry if wanted. */
export function BringBack({
  change,
  version,
}: {
  change: ActivityChange;
  version: Version;
}) {
  const { projectId } = projectRoute.useParams();
  const { entry: key = '', from } = screenRoute.useSearch();
  const { data } = useQuery(activityEntryQueryOptions(projectId, key, from));
  const [isOpen, setIsOpen] = useState(false);
  const choices = data ? returnable(data, version) : [];

  if (!choices.some(({ id }) => id === change.id)) {
    return null;
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
      <AlertDialogTrigger asChild>
        <Button size='sm' variant='outline'>
          <Undo2 />
          Bring back
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <BringBackForm
          choices={choices}
          first={change.id}
          version={version}
          onDone={() => setIsOpen(false)}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}

function BringBackForm({
  choices,
  first,
  version,
  onDone,
}: {
  choices: ActivityChange[];
  /** The one that is chosen when it opens. */
  first: string;
  version: Version;
  onDone: () => void;
}) {
  const { projectId } = projectRoute.useParams();
  const { entry: key = '', from } = screenRoute.useSearch();
  const [chosen, setChosen] = useState([first]);
  const only = choices.length === 1 ? choices[0] : undefined;
  const isAll = chosen.length === choices.length;
  const bringBack = useMutation({
    ...bringBackMutationOptions(projectId),
    onSuccess: ({ returned, autoPublished }) => {
      onDone();
      const back = returned.filter(({ problem }) => problem === null);

      if (back.length > 0) {
        notify.success(
          `Brought back ${back.length === 1 ? back[0]!.name : `${back.length} things`}`,
        );
      }

      for (const { name, problem } of returned) {
        if (problem !== null) {
          notify.warning(`Not brought back: ${name}`, problem);
        }
      }

      tellPublished('Brought back', autoPublished);
    },
  });

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {only
            ? `Bring back “${only.name}” as it was ${version} the changes?`
            : `Bring back how it was ${version} the changes?`}
        </AlertDialogTitle>
        <AlertDialogDescription>
          This replaces how it is now, which you can still find in Activity.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div className='grid max-h-[50dvh] gap-2 overflow-y-auto text-sm'>
        {bringBack.isError && (
          <p role='alert' className='text-destructive'>
            {bringBack.error.message}
          </p>
        )}
        {!only && (
          <>
            <Label className='cursor-pointer border-b pb-2'>
              <Checkbox
                checked={isAll || (chosen.length > 0 && 'indeterminate')}
                onCheckedChange={() =>
                  setChosen(isAll ? [] : choices.map(({ id }) => id))
                }
              />
              Everything
            </Label>
            {choices.map(({ id, name }) => (
              <Label key={id} className='min-w-0 cursor-pointer font-normal'>
                <Checkbox
                  checked={chosen.includes(id)}
                  onCheckedChange={(checked) =>
                    setChosen((previous) =>
                      checked === true
                        ? [...previous, id]
                        : previous.filter((item) => item !== id),
                    )
                  }
                />
                <span className='truncate'>{name}</span>
              </Label>
            ))}
          </>
        )}
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel variant='ghost' disabled={bringBack.isPending}>
          Cancel
        </AlertDialogCancel>
        <Button
          disabled={bringBack.isPending || chosen.length === 0}
          onClick={() =>
            bringBack.mutate({
              data: {
                projectId,
                key,
                version,
                ids: chosen,
                ...(from && { from }),
              },
            })
          }
        >
          {bringBack.isPending && <Spinner />}
          Bring back
        </Button>
      </AlertDialogFooter>
    </>
  );
}
