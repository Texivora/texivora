import { useForm } from '@tanstack/react-form';
import { siteSlug, slugFromName } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Spinner } from '@texivora/ui/components/spinner';
import { z } from 'zod';
import type { PublishInput } from '../../-hooks/publish-site';
import { siteUrl } from '../../-utils/releases';
import { AutoPublishField } from './auto-publish-field';

const schema = z.object({ siteSlug, autoPublish: z.boolean() });
// Publishing again keeps the saved address, which may predate today's rules.
const republishSchema = z.object({
  siteSlug: z.string(),
  autoPublish: z.boolean(),
});

/** Publishes a site that is not live, choosing its address the first time. */
export function PublishForm({
  projectName,
  address,
  sitesUrl,
  pending,
  onPublish,
}: {
  projectName: string;
  address: string | null;
  sitesUrl: string;
  pending: boolean;
  onPublish: (input: PublishInput) => Promise<unknown>;
}) {
  const form = useForm({
    defaultValues: {
      siteSlug: address ?? slugFromName(projectName),
      // On by default, so the live site keeps up with pages saved by hand.
      autoPublish: true,
    },
    validators: { onSubmit: address ? republishSchema : schema },
    onSubmit: async ({ value }) => {
      await onPublish(
        address ? { autoPublish: value.autoPublish } : value,
      ).catch(() => {});
    },
  });

  return (
    <form
      className='space-y-4'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      {!address && (
        <form.Field name='siteSlug'>
          {(field) => (
            <Field className='gap-1'>
              <FieldLabel htmlFor='site-address'>Site address</FieldLabel>
              <Input
                id='site-address'
                disabled={pending}
                autoFocus
                value={field.state.value}
                maxLength={52}
                onChange={(event) => field.handleChange(event.target.value)}
              />
              <FieldDescription className='truncate text-xs'>
                {siteUrl(sitesUrl, field.state.value || 'your-site')}
              </FieldDescription>
              <FieldError errors={field.state.meta.errors} />
            </Field>
          )}
        </form.Field>
      )}
      <form.Field name='autoPublish'>
        {(field) => (
          <AutoPublishField
            checked={field.state.value}
            disabled={pending}
            onCheckedChange={field.handleChange}
          />
        )}
      </form.Field>
      <Button
        size='sm'
        type='submit'
        disabled={pending}
        className='w-full cursor-pointer'
      >
        {pending && <Spinner />}
        Publish
      </Button>
    </form>
  );
}
