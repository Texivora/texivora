import { useQuery } from '@tanstack/react-query';
import { useSelector } from '@tanstack/react-store';
import {
  ActionRow,
  ActionRowAction,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import {
  assignSlugs,
  type PageDocument,
  pageAddress,
  pageAddressSlug,
} from '@texivora/kernel';
import { Input } from '@texivora/ui/components/input';
import { useCollections } from '../../../-hooks/collections';
import { pagesQueryOptions } from '../../../-utils/pages';
import { ItemPageControls } from '../item-page';
import { PageControls } from '../page-controls';
import { PageSettings } from '../page-settings';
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

/** The page's address, and what plugins add to its settings. */
export function PageDetails() {
  const {
    initialPage,
    state: { form, formId },
    edits: { source, latest },
  } = useEditor();
  const name = useSelector(form.store, ({ values }) => values.name);
  const slug = useSelector(form.store, ({ values }) => values.slug);
  const collections = useCollections();
  const { data: pages } = useQuery(
    pagesQueryOptions(initialPage.applicationId, initialPage.partId),
  );
  // The same page publishing serves at the site's root.
  const isHome =
    pages?.find(({ id }) => id === initialPage.id)?.isHome ??
    initialPage.id === initialPage.partId;

  /** What the address of a page for each item is made from. */
  function itemsNameOf(itemsOf: string | null | undefined, usual: string) {
    return itemsOf
      ? (collections.find(({ id }) => id === itemsOf)?.slug ?? usual)
      : undefined;
  }

  const fixed = fixedAddress(initialPage.document.role, isHome);
  const self = {
    id: initialPage.id,
    name,
    slug: null,
    itemsName: itemsNameOf(source.itemsOf, name),
  };
  // What it is published at while the field is empty, as other pages can
  // already have the address that its name makes.
  const { assigned = '' } =
    assignSlugs(
      pages?.some(({ id }) => id === self.id)
        ? pages.map((page) =>
            page.id === self.id
              ? self
              : {
                  ...page,
                  itemsName: page.isHome
                    ? undefined
                    : itemsNameOf(page.itemsOf, page.name),
                },
          )
        : [self],
      pages?.find((page) => page.isHome)?.id,
    ).find(({ id }) => id === self.id) ?? {};
  const ownSlug = pageAddressSlug(assigned);

  /** The address of the page, which one that is shown for others has not. */
  function shownPath() {
    if (initialPage.document.role) {
      return undefined;
    }

    return isHome ? '' : `${slug || ownSlug}${source.itemsOf ? '/item' : ''}`;
  }

  return (
    <>
      <section aria-label='Page details' className='space-y-3 p-4'>
        <h3 className='text-xs font-semibold'>Address</h3>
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
                <ActionRow isSmall>
                  <ActionRowTitle controlId={`${formId}-slug`}>
                    Page URL
                  </ActionRowTitle>
                  <ActionRowAction
                    problem={field.state.meta.errors[0]?.message}
                  >
                    <span className='text-muted-foreground'>/</span>
                    <Input
                      form={formId}
                      id={`${formId}-slug`}
                      value={field.state.value}
                      placeholder={ownSlug}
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
                  </ActionRowAction>
                </ActionRow>
              )}
            </form.Field>
          </>
        )}
        <p className='text-xs text-muted-foreground'>
          Published with the next save and publish.
        </p>
      </section>
      <PageSettings isHome={isHome} path={shownPath()} />
      <PageControls pageId={initialPage.id} />
    </>
  );
}
