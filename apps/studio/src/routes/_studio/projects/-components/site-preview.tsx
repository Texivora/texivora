import { useNavigate } from '@tanstack/react-router';
import { colorScheme, nextOption, pageRole, rolePages } from '@texivora/kernel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { type ComponentProps, useRef, useState } from 'react';
import {
  releaseLink,
  releasePages,
  releasePreview,
} from '../-utils/release-preview';

type SiteFiles = { path: string; body: string }[];

/** The page a site serves at a path, named for the page picker. */
function pageLabel(path: string) {
  if (path === 'index.html') {
    return 'Home';
  }

  const role = pageRole.options.find((role) => rolePages[role].file === path);

  if (role) {
    return rolePages[role].name;
  }

  return `/${path.replace(/\/index\.html$/, '')}`;
}

/** A site's pages, and which one the address names, or else its Home page. */
function shownPage(files: SiteFiles, page: string | undefined) {
  const pages = releasePages(files);

  return { pages, current: page && pages.includes(page) ? page : pages[0] };
}

/** Shows another page of the site, as `page` in the address. */
function useOpenPage() {
  const navigate = useNavigate();

  return (path: string) =>
    void navigate({
      to: '.',
      search: (previous) => ({ ...previous, page: path }),
    });
}

/** Chooses the page of a site to look at, when it has more than one. */
export function SitePagePicker({
  label,
  files,
  page,
}: {
  label: string;
  files: SiteFiles;
  page: string | undefined;
}) {
  const { pages, current } = shownPage(files, page);
  const openPage = useOpenPage();

  if (pages.length < 2 || !current) {
    return null;
  }

  return (
    <Select value={current} onValueChange={openPage}>
      <SelectTrigger aria-label={label} size='sm' className='w-40'>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {pages.map((path) => (
          <SelectItem key={path} value={path}>
            {pageLabel(path)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Shows the next scheme of a button, as a site's own script would. */
function chooseScheme(content: Document, button: Element) {
  const schemes = button.getAttribute('data-schemes')?.split(' ') ?? [];
  const options = colorScheme.array().parse(schemes);
  const { value } = nextOption(
    { options: options.map((scheme) => ({ value: scheme })) },
    colorScheme.parse(content.documentElement.dataset.scheme),
    content.defaultView?.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light',
  );
  content.documentElement.dataset.scheme = value;

  return value;
}

/**
 * A site from its files, working as if it was published: its links open its
 * other pages, scroll to sections and open outside addresses in a new tab.
 * Pages render in a sandboxed frame without scripts. The frame shares Studio's
 * origin only so Studio can follow its links; with scripts off, the markup
 * cannot use it.
 */
export function SitePreview({
  title,
  files,
  page,
  fileSrc,
}: {
  title: string;
  files: SiteFiles;
  page: string | undefined;
  /** Where Studio loads an image or a font of the site from. */
  fileSrc: (file: string) => string;
}) {
  // The page whose links Studio follows, once the frame has loaded it.
  const [followed, setFollowed] = useState<string>();
  const { pages, current } = shownPage(files, page);
  // How far each page is scrolled, so another version of it opens there too.
  const scrolled = useRef<{ page: string | undefined; top: number }>(undefined);
  // The scheme that was chosen on one of its pages, which the others follow.
  const scheme = useRef<string>(undefined);
  const openPage = useOpenPage();
  const html = current ? releasePreview(files, current, fileSrc) : '';

  /** Follows links inside the frame, which cannot navigate on its own. */
  function followLinks(frame: HTMLIFrameElement) {
    const content = frame.contentDocument;

    if (scheme.current && content?.documentElement.dataset.scheme) {
      content.documentElement.dataset.scheme = scheme.current;
    }

    content?.addEventListener('scroll', () => {
      scrolled.current = {
        page: current,
        top: content.scrollingElement?.scrollTop ?? 0,
      };
    });
    content?.addEventListener('click', (event) => {
      const pressed =
        event.target instanceof content.defaultView!.Element
          ? event.target.closest('a[href], [data-schemes]')
          : null;

      if (!pressed) {
        return;
      }

      if (pressed.hasAttribute('data-schemes')) {
        scheme.current = chooseScheme(content, pressed);

        return;
      }

      event.preventDefault();
      const link = releaseLink(pressed.getAttribute('href') ?? '', pages);

      if (link?.type === 'page') {
        openPage(link.path);
      } else if (link?.type === 'section') {
        content
          .getElementById(link.id)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (link?.type === 'external') {
        window.open(link.href, '_blank', 'noopener,noreferrer');
      }
    });
  }

  return (
    <iframe
      title={title}
      sandbox='allow-same-origin'
      srcDoc={html}
      onLoad={(event) => {
        const { currentTarget: frame } = event;

        if (scrolled.current?.page === current) {
          frame.contentWindow?.scrollTo(0, scrolled.current?.top ?? 0);
        }

        followLinks(frame);
        setFollowed(html);
      }}
      // A page shows before it has loaded. Until then a click on a link
      // would be lost, so the frame takes none.
      aria-busy={followed !== html}
      className={cn(
        'size-full rounded-md border bg-white',
        followed !== html && 'pointer-events-none',
      )}
    />
  );
}

/** Where a site shows once its files are there. */
export function SitePreviewSkeleton({
  className,
  ...props
}: ComponentProps<typeof Skeleton>) {
  return (
    <Skeleton
      className={cn('size-full rounded-md border', className)}
      {...props}
    />
  );
}
