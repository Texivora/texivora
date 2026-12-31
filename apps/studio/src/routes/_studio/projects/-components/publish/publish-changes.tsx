import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { useAutoPublish } from '../../-hooks/auto-publish';
import { usePublishSite } from '../../-hooks/publish-site';
import { AutoPublishField } from './auto-publish-field';

/** Brings a live site up to date, now or with each save. */
export function PublishChanges({
  partId,
  changed,
  autoPublish,
}: {
  partId: string;
  /** Whether something saved is not on the live site yet. */
  changed: boolean;
  autoPublish: boolean;
}) {
  const publish = usePublishSite(partId);
  const auto = useAutoPublish(partId);
  const pending = publish.isPending || auto.isPending;

  return (
    <>
      <p role='status' className='text-xs text-muted-foreground'>
        {changed
          ? 'Saved changes are not published yet.'
          : 'The live site matches your saved pages.'}
      </p>
      <Button
        size='sm'
        variant={changed ? 'default' : 'outline'}
        disabled={pending}
        className='w-full cursor-pointer'
        onClick={() => publish.mutate({})}
      >
        {publish.isPending && <Spinner />}
        Publish changes
      </Button>
      <AutoPublishField
        checked={auto.isPending ? auto.variables : autoPublish}
        disabled={pending}
        onCheckedChange={(enabled) => auto.mutate(enabled)}
      />
    </>
  );
}
