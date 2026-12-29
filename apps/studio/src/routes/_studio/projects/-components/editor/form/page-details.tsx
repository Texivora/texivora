import { useQuery } from '@tanstack/react-query';
import { useSelector } from '@tanstack/react-store';
import {
  homePageId,
  type PageDocument,
  pageAddress,
  slugFromName,
} from '@texivora/kernel';
import { Field, FieldError, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Textarea } from '@texivora/ui/components/textarea';
import { useCollections } from '../../../-hooks/collections';
import { pagesQueryOptions } from '../../../-utils/pages';
import { ItemPageControls } from '../item-page';
import { PageControls } from '../page-controls';
import { useEditor } from './editor';

/** Where a page with a fixed address shows, or undefined for other pages. */
function fixedAddress(role: PageDocument['role'], isHome: boolean) {
  switch (role) {
    case 'notFound':
      return 'Shown for addresses your site does not have.';
    case 'error':
      return 'Shown when a page of your site fails to load.';
    default:
      return isHome
        ? "The home page is published at your site's address."
        : undefined;
  }
}

/** The page's address and what searches and shared links say about it. */
export function PageDetails() {
  const {
    initialPage,
    state: { form, formId },
    edits: { source, latest },
  } = useEditor();
  const name = useSelector(form.store, ({ values }) => values.name);
  const collections = useCollections();
  const { data: pages } = useQuery(
    pagesQueryOptions(initialPage.applicationId, initialPage.partId),
  );
  // The same page publishing serves at the site's root.
  const isHome =
    initialPage.id ===
    homePageId(pages ?? [{ id: initialPage.partId }], initialPage.partId);
  const itemCollection = collections.find(({ id }) => id === source.itemsOf);
  const fixed = fixedAddress(initialPage.document.role, isHome);

  return (
    <>
      <section aria-label='Page details' className='space-y-3 p-4'>
        <h3 className='text-xs font-semibold'>Search and sharing</h3>
        {fixed ? (
          <p className='text-xs text-muted-foreground'>{fixed}</p>
        ) : (
          <>
            <ItemPageControls
              itemsOf={source.itemsOf}
              onChange={(itemsOf) => {
                // Choosing a collection saves a variable first.
                const { document, commit } = latest();
                const { itemsOf: _, ...rest } = document;
                commit(itemsOf ? { ...rest, itemsOf } : rest);
              }}
            />
            <form.Field name='slug'>
              {(field) => (
                <Field className='gap-1'>
                  <FieldLabel htmlFor={`${formId}-slug`} className='text-xs'>
                    Page URL
                  </FieldLabel>
                  <div className='flex items-center gap-1 text-sm'>
                    <span className='text-muted-foreground'>/</span>
                    <Input
                      form={formId}
                      id={`${formId}-slug`}
                      value={field.state.value}
                      placeholder={
                        initialPage.slug ??
                        slugFromName(itemCollection?.slug ?? name)
                      }
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      onBlur={() => {
                        const address = pageAddress.safeParse(
                          field.state.value,
                        );

                        // Shows it as it is saved, without slashes around it.
                        if (address.success) {
                          field.handleChange(address.data);
                        }

                        field.handleBlur();
                      }}
                    />
                    {source.itemsOf && (
                      <span className='shrink-0 text-muted-foreground'>
                        /item
                      </span>
                    )}
                  </div>
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>
          </>
        )}
        <form.Field name='title'>
          {(field) => (
            <Field className='gap-1'>
              <FieldLabel htmlFor={`${formId}-title`} className='text-xs'>
                Search title
              </FieldLabel>
              <Input
                form={formId}
                id={`${formId}-title`}
                value={field.state.value}
                maxLength={100}
                placeholder={name}
                onChange={(event) => field.handleChange(event.target.value)}
                onBlur={field.handleBlur}
              />
              <FieldError errors={field.state.meta.errors} />
            </Field>
          )}
        </form.Field>
        <form.Field name='description'>
          {(field) => (
            <Field className='gap-1'>
              <FieldLabel htmlFor={`${formId}-description`} className='text-xs'>
                Search description
              </FieldLabel>
              <Textarea
                form={formId}
                id={`${formId}-description`}
                value={field.state.value}
                maxLength={300}
                rows={3}
                placeholder='Uses the project description'
                onChange={(event) => field.handleChange(event.target.value)}
                onBlur={field.handleBlur}
              />
              <FieldError errors={field.state.meta.errors} />
            </Field>
          )}
        </form.Field>
        <p className='text-xs text-muted-foreground'>
          Published with the next save and publish.
        </p>
      </section>
      <PageControls pageId={initialPage.id} />
    </>
  );
}
