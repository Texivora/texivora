import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { MoreHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  useCanEditItems,
  useItemEnvironment,
} from '../../../-hooks/item-environment';
import type { ProjectCollection } from '../../../-utils/collections';
import { FieldInput } from './field-input';
import {
  ItemPanelBody,
  ItemPanelDescription,
  ItemPanelFooter,
  ItemPanelFrame,
  ItemPanelHeader,
  ItemPanelTitle,
} from './layout';

/** The form of an item while it loads. Its fields are known already. */
export function ItemPanelSkeleton({
  collection,
  children,
}: {
  collection: ProjectCollection;
  /** The button that closes the panel, which works. */
  children: ReactNode;
}) {
  const environment = useItemEnvironment();
  const canEdit = useCanEditItems(environment);
  const live = environment === 'live';

  return (
    <ItemPanelFrame role='status' aria-label='Loading the item'>
      <ItemPanelHeader>
        <div className='min-w-0 flex-1'>
          <ItemPanelTitle className='flex h-5 items-center'>
            <Skeleton className='h-3.5 w-40' />
          </ItemPanelTitle>
          <ItemPanelDescription>
            {live && <Skeleton className='h-5.5 w-18 rounded-full' />}
            <div className='flex h-4 items-center'>
              <Skeleton className='h-3 w-24' />
            </div>
          </ItemPanelDescription>
        </div>
        {canEdit && (
          <Button
            type='button'
            size='icon'
            variant='ghost'
            disabled
            aria-label='Item actions'
            className='size-8 shrink-0'
          >
            <MoreHorizontal className='size-4' />
          </Button>
        )}
        {children}
      </ItemPanelHeader>
      <ItemPanelBody className='overflow-y-hidden'>
        {collection.fields.map((field) => (
          <Field key={field.id} className='gap-1'>
            <FieldLabel>
              {field.name}
              {field.required && (
                <span className='text-muted-foreground'> (required)</span>
              )}
            </FieldLabel>
            {/* As high as the field, but it doesn't look empty. */}
            <Skeleton aria-hidden='true'>
              <div inert className='invisible'>
                <FieldInput
                  id={`loading-field-${field.id}`}
                  field={field}
                  value={undefined}
                  disabled
                  onChange={() => undefined}
                />
              </div>
            </Skeleton>
          </Field>
        ))}
        {canEdit && (
          <Field className='gap-1'>
            <FieldLabel>Address</FieldLabel>
            <Skeleton className='h-9' />
            <FieldDescription>
              {live
                ? 'Follows the title until the item is published.'
                : 'Follows the title unless you choose one.'}
            </FieldDescription>
          </Field>
        )}
      </ItemPanelBody>
      {canEdit && (
        <ItemPanelFooter>
          <Button type='button' variant='outline' disabled>
            Save
          </Button>
          {live && (
            <Button type='button' disabled>
              Save and publish
            </Button>
          )}
        </ItemPanelFooter>
      )}
    </ItemPanelFrame>
  );
}
