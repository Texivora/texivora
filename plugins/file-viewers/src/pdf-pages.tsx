import { useVirtualizer } from '@tanstack/react-virtual';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Minus, Plus } from 'lucide-react';
import {
  type Ref,
  type RefObject,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

// It has to be set where the components are used, or their default wins.
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

/** What draws the pictures of many scanned documents, by the names it asks for. */
const decoders: Readonly<Record<string, URL>> = {
  'jbig2.wasm': new URL('pdfjs-dist/wasm/jbig2.wasm', import.meta.url),
  'openjpeg.wasm': new URL('pdfjs-dist/wasm/openjpeg.wasm', import.meta.url),
  'qcms_bg.wasm': new URL('pdfjs-dist/wasm/qcms_bg.wasm', import.meta.url),
};

/** Finds the decoders where the build put them, under names of its own. */
class Decoders {
  async fetch({ filename }: { filename: string }) {
    const url = decoders[filename];
    const response = url && (await fetch(url));

    if (!response?.ok) {
      throw new Error(`${filename} could not be loaded.`);
    }

    return new Uint8Array(await response.arrayBuffer());
  }
}

// The same one each time, or the document would load again.
const options = { BinaryDataFactory: Decoders, useWorkerFetch: false };

const zooms = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
/** The space around and between pages. */
const gap = 16;
/** The widest that a page is at 100%. */
const widestPage = 900;

/** The width that an element has, once that is known. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!ref.current) {
      return;
    }

    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.floor(entry?.contentRect.width ?? 0)),
    );
    observer.observe(ref.current);

    return () => observer.disconnect();
  }, []);

  return { ref, width };
}

/** Every page below each other. Only those near what is in view are drawn. */
function Pages({
  total,
  ratio,
  width,
  scroller,
  goTo,
  onPage,
}: {
  total: number;
  /** How high the first page is for its width, until each has its own. */
  ratio: number;
  width: number;
  scroller: RefObject<HTMLDivElement | null>;
  /** Gets what brings a page into view, for the links in the document. */
  goTo: Ref<(page: number) => void>;
  onPage: (page: number) => void;
}) {
  // Heights come from the document and are never measured, since a page that
  // still loads would move everything below it.
  const ratios = useRef(new Map<number, number>());
  const heightOf = (index: number) =>
    Math.round(width * (ratios.current.get(index) ?? ratio));
  const virtualizer = useVirtualizer({
    count: total,
    getScrollElement: () => scroller.current,
    estimateSize: heightOf,
    gap,
    overscan: 1,
  });
  const { scrollOffset, scrollRect } = virtualizer;
  const middle = (scrollOffset ?? 0) + (scrollRect?.height ?? 0) / 2;
  const items = virtualizer.getVirtualItems();
  const current =
    (items.findLast(({ start }) => start <= middle)?.index ?? 0) + 1;

  useEffect(() => onPage(current), [onPage, current]);
  useImperativeHandle(
    goTo,
    () => (page) => virtualizer.scrollToIndex(page - 1, { align: 'start' }),
    [virtualizer],
  );

  // Every height changes with the width, and the same page stays in view.
  const resize = useEffectEvent((_: number) => {
    virtualizer.measure();

    if (current > 1) {
      virtualizer.scrollToIndex(current - 1, { align: 'start' });
    }
  });
  useEffect(() => resize(width), [width]);

  return (
    <div
      className='relative mx-auto'
      style={{ width, height: virtualizer.getTotalSize() }}
    >
      {items.map(({ key, index, start, size }) => (
        <div
          key={key}
          className='absolute inset-x-0 top-0 overflow-hidden bg-white shadow-sm'
          style={{ height: size, transform: `translateY(${start}px)` }}
        >
          <Page
            pageNumber={index + 1}
            width={width}
            loading={null}
            onLoadSuccess={({ originalWidth, originalHeight }) => {
              ratios.current.set(index, originalHeight / originalWidth);
              virtualizer.resizeItem(index, heightOf(index));
            }}
          />
        </div>
      ))}
    </div>
  );
}

function Zoom({
  zoom,
  onZoom,
}: {
  zoom: number;
  onZoom: (zoom: number) => void;
}) {
  const at = zooms.indexOf(zoom);

  return (
    <div className='flex items-center gap-1'>
      <Button
        size='icon-sm'
        variant='ghost'
        aria-label='Zoom out'
        disabled={at === 0}
        onClick={() => onZoom(zooms[at - 1] ?? zoom)}
      >
        <Minus />
      </Button>
      <span className='w-10 text-center tabular-nums'>
        {Math.round(zoom * 100)}%
      </span>
      <Button
        size='icon-sm'
        variant='ghost'
        aria-label='Zoom in'
        disabled={at === zooms.length - 1}
        onClick={() => onZoom(zooms[at + 1] ?? zoom)}
      >
        <Plus />
      </Button>
    </div>
  );
}

/** Shows a PDF. Text in it can be selected, and its links open elsewhere. */
export default function PdfPages({
  name,
  content,
}: {
  name: string;
  content: Blob;
}) {
  const { ref, width } = useWidth();
  const goTo = useRef<(page: number) => void>(null);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState<{ total: number; ratio: number }>();
  const pageWidth = Math.round(Math.min(width - gap * 2, widestPage) * zoom);

  return (
    <div className='flex min-h-0 flex-1 flex-col'>
      <div
        ref={ref}
        role='document'
        aria-label={name}
        // Someone without a mouse scrolls it with the keyboard.
        // biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls
        tabIndex={0}
        className='min-h-0 flex-1 overflow-auto bg-muted/40 p-4 outline-none'
      >
        <Document
          file={content}
          options={options}
          // A page that loads would otherwise take the others away meanwhile.
          suspense={false}
          onItemClick={({ pageNumber }) => goTo.current?.(pageNumber)}
          externalLinkTarget='_blank'
          externalLinkRel='noopener noreferrer'
          loading={<Skeleton className='mx-auto h-96 max-w-4xl' />}
          error={
            <p role='alert'>
              This PDF can’t be shown. You can still download it.
            </p>
          }
          onLoadSuccess={async (pdf) => {
            const first = await pdf.getPage(1);
            const { width, height } = first.getViewport({ scale: 1 });
            setOpened({ total: pdf.numPages, ratio: height / width });
          }}
        >
          {opened && pageWidth > 0 && (
            <Pages
              {...opened}
              width={pageWidth}
              scroller={ref}
              goTo={goTo}
              onPage={setPage}
            />
          )}
        </Document>
      </div>
      {opened && (
        <div className='flex items-center gap-3 border-t px-4 py-1.5'>
          <Zoom zoom={zoom} onZoom={setZoom} />
          <span role='status' className='text-muted-foreground'>
            Page {page} of {opened.total}
          </span>
        </div>
      )}
    </div>
  );
}
