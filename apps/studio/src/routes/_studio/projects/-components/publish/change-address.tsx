import { useForm } from '@tanstack/react-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { siteSlug } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@texivora/ui/components/dialog';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Spinner } from '@texivora/ui/components/spinner';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';
import { changeSiteAddress } from '../../../../../server/functions';
import { notify } from '../../../-utils/notify';
import { refreshSites } from '../../-utils/domains';
import { siteUrl } from '../../-utils/releases';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

const schema = z.object({ siteSlug });

type SiteAt = { partId: string; address: string; sitesUrl: string };

function hostOf(sitesUrl: string, address: string) {
  return siteUrl(sitesUrl, address).replace(/^https?:\/\//, '');
}

/** Gives a site another address of ours, in place of the one it has. */
export function ChangeAddress(site: SiteAt) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          size='icon-xs'
          variant='ghost'
          aria-label='Change Texivora address'
          title='Change Texivora address'
          className='shrink-0 cursor-pointer'
        >
          <Pencil />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change the Texivora address</DialogTitle>
          <DialogDescription>
            {hostOf(site.sitesUrl, site.address)} stays yours, and sends
            visitors to the new address.
          </DialogDescription>
        </DialogHeader>
        <AddressForm {...site} onDone={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AddressForm({
  partId,
  address,
  sitesUrl,
  onDone,
}: SiteAt & { onDone: () => void }) {
  const { projectId } = projectRoute.useParams();
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (value: string) =>
      changeSiteAddress({ data: { projectId, partId, siteSlug: value } }),
    onSuccess: async ({ siteSlug: changed }) => {
      await refreshSites(queryClient, projectId);
      onDone();
      notify.success(
        'Address changed',
        `The site is at ${hostOf(sitesUrl, changed)} now.`,
      );
    },
  });
  const form = useForm({
    defaultValues: { siteSlug: address },
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => change.mutate(value.siteSlug.trim()),
  });

  return (
    <form
      className='space-y-4'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name='siteSlug'>
        {(field) => (
          <Field
            className='gap-1'
            data-invalid={change.isError || !field.state.meta.isValid}
          >
            <FieldLabel htmlFor='changed-address'>Site address</FieldLabel>
            <Input
              id='changed-address'
              autoCapitalize='none'
              autoComplete='off'
              spellCheck={false}
              maxLength={52}
              readOnly={change.isPending}
              aria-invalid={change.isError || !field.state.meta.isValid}
              value={field.state.value}
              onChange={(event) => {
                change.reset();
                field.handleChange(event.target.value);
              }}
            />
            <FieldDescription className='truncate text-xs'>
              {siteUrl(sitesUrl, field.state.value || 'your-site')}
            </FieldDescription>
            <FieldError errors={field.state.meta.errors} />
            {change.isError && <FieldError>{change.error.message}</FieldError>}
          </Field>
        )}
      </form.Field>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant='ghost' className='cursor-pointer'>
            Cancel
          </Button>
        </DialogClose>
        <form.Subscribe selector={({ values }) => values.siteSlug.trim()}>
          {(value) => (
            <Button
              type='submit'
              disabled={change.isPending || !value || value === address}
              className='cursor-pointer'
            >
              {change.isPending && <Spinner />}
              Change address
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  );
}
