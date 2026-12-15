import type { CopyNote } from '@texivora/kernel';

/** What copying an app could not keep on one page. */
export type PageCopyNotes = {
  pageId: string;
  pageName: string;
  notes: CopyNote[];
};

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * What a copy could not keep, in a sentence per page, such as "Home: 1 link
 * to a page outside the app was removed." Empty when everything carried over.
 */
export function copyReport(pages: PageCopyNotes[]) {
  return pages
    .map((page) => {
      const links = page.notes.filter(
        (note) => note.kind === 'droppedLink',
      ).length;
      const sizes = page.notes.filter(
        (note) => note.kind === 'sizeDifference',
      ).length;
      const parts = [
        links > 0
          ? `${plural(links, 'link', 'links')} to a page outside the app ${links === 1 ? 'was' : 'were'} removed`
          : undefined,
        sizes > 0
          ? `${plural(sizes, 'element looks', 'elements look')} slightly different on some sizes`
          : undefined,
      ].filter(Boolean);

      return `${page.pageName}: ${parts.join('; ')}.`;
    })
    .join(' ');
}
