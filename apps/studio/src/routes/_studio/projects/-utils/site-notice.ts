import { notify } from '../../-utils/notify';

/** What a change to live data did to the sites that show it. */
type SiteUpdate = { updated: true } | { updated: false; message: string };

/**
 * A change to live data that says so when the project's live site could not
 * follow it. The change itself is saved either way.
 */
export function withSiteNotice<
  Input,
  Output extends { siteUpdate: SiteUpdate | null },
>(mutation: (input: Input) => Promise<Output>) {
  return async (input: Input) => {
    const result = await mutation(input);

    if (result.siteUpdate && !result.siteUpdate.updated) {
      notify.warning(
        'Saved, but the live site was not updated',
        result.siteUpdate.message,
      );
    }

    return result;
  };
}
