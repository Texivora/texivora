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
  recoverMutationOptions,
} from './entries';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const screenRoute = getRouteApi('/_studio/projects/$projectId/$screen');

type Version = 'before' | 'after';

/** What of an entry can be as it was in one version of it. */
function recoverableOf(
  {
    changes,
    recoverable,
  }: { changes: ActivityChange[]; recoverable: string[] },
  version: Version,
) {
  const missing = version === 'before' ? 'added' : 'removed';

  return changes.filter(
    ({ kind, change }) => recoverable.includes(kind) && change !== missing,
  );
}

/** Has a change be again as it is shown, with others of the entry if wanted. */
export function Recover({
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
  const choices = data ? recoverableOf(data, version) : [];

  if (!choices.some(({ id }) => id === change.id)) {
    return null;
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
      <AlertDialogTrigger asChild>
        <Button size='sm' variant='outline'>
          <Undo2 />
          Recover
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <RecoverForm
          choices={choices}
          first={change.id}
          version={version}
          onDone={() => setIsOpen(false)}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}

function RecoverForm({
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
  const recover = useMutation({
    ...recoverMutationOptions(projectId),
    onSuccess: ({ results, autoPublished }) => {
      onDone();
      const recovered = results.filter(({ problem }) => problem === null);

      if (recovered.length > 0) {
        notify.success(
          `Recovered ${recovered.length === 1 ? recovered[0]!.name : `${recovered.length} things`}`,
        );
      }

      for (const { name, problem } of results) {
        if (problem !== null) {
          notify.warning(`Not recovered: ${name}`, problem);
        }
      }

      tellPublished('Recovered', autoPublished);
    },
  });

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {only
            ? `Recover “${only.name}” as it was ${version} the changes?`
            : `Recover how it was ${version} the changes?`}
        </AlertDialogTitle>
        <AlertDialogDescription>
          This replaces how it is now, which you can still find in Activity.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div className='grid max-h-[50dvh] gap-2 overflow-y-auto text-sm'>
        {recover.isError && (
          <p role='alert' className='text-destructive'>
            {recover.error.message}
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
        <AlertDialogCancel variant='ghost' disabled={recover.isPending}>
          Cancel
        </AlertDialogCancel>
        <Button
          disabled={recover.isPending || chosen.length === 0}
          onClick={() =>
            recover.mutate({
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
          {recover.isPending && <Spinner />}
          Recover
        </Button>
      </AlertDialogFooter>
    </>
  );
}
