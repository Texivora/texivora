import { useDebouncedValue } from '@tanstack/react-pacer';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  type ReactNode,
  type Ref,
  type RefObject,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Document, Page, pdfjs, usePageContext } from 'react-pdf';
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
const options = {
  BinaryDataFactory: Decoders,
  useWorkerFetch: false,
  // It takes a while to start, so all documents share one that is there early.
  worker: new pdfjs.PDFWorker(),
};

/** The space between pages. */
const gap = 16;
/** The widest that a page is at 100%. */
const widestPage = 900;
/** More than this costs a lot to draw, and nobody sees it. */
const sharpest = 2;

/**
 * The text of a page, which can be selected. It is put together before it is
 * in the document. PDF.js measures each piece as it adds it, and the browser
 * would lay out all of Studio again every time.
 */
function PageText() {
  const { page, scale } = usePageContext() ?? {};
  const place = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!page || !scale) {
      return;
    }

    const container = document.createElement('div');
    container.className = 'textLayer';
    const layer = new pdfjs.TextLayer({
      container,
      textContentSource: page.streamTextContent({ includeMarkedContent: true }),
      viewport: page.getViewport({ scale }),
    });

    async function show() {
      try {
        await layer.render();
      } catch {
        // It is no longer needed, or the page has no text that can be read.
        return;
      }

      // Without it, a selection jumps when it leaves the text.
      const end = document.createElement('div');
      end.className = 'endOfContent';
      container.append(end);
      place.current?.replaceChildren(container);
    }

    void show();

    return () => layer.cancel();
  }, [page, scale]);

  function select(isSelecting: boolean) {
    place.current?.firstElementChild?.classList.toggle(
      'selecting',
      isSelecting,
    );
  }

  return (
    <div
      ref={place}
      onPointerDown={() => select(true)}
      onPointerUp={() => select(false)}
      onPointerCancel={() => select(false)}
    />
  );
}

/**
 * One page. When its width changes, what was drawn stays and is stretched
 * until it is there in the new width. That is unseen until then, as an empty
 * page is white.
 */
function PdfPage({
  number,
  width,
  drawAt,
  onRatio,
  onDrawn,
}: {
  number: number;
  width: number;
  /** The width to draw it for, which follows `width` a little later. */
  drawAt: number;
  /** How high it is for its width. */
  onRatio: (ratio: number) => void;
  onDrawn: () => void;
}) {
  const [drawn, setDrawn] = useState(drawAt);

  return [...new Set([drawn, drawAt])].map((each) => (
    <div
      key={each}
      className='absolute top-0 left-0 origin-top-left'
      style={{
        width: each,
        transform: `scale(${width / each})`,
        opacity: each === drawn ? undefined : 0,
      }}
      inert={each !== drawn}
    >
      <Page
        pageNumber={number}
        width={each}
        devicePixelRatio={Math.min(window.devicePixelRatio, sharpest)}
        loading={null}
        renderTextLayer={false}
        onLoadSuccess={({ originalWidth, originalHeight }) =>
          onRatio(originalHeight / originalWidth)
        }
        onRenderSuccess={() => {
          setDrawn(each);
          onDrawn();
        }}
      >
        <PageText />
      </Page>
    </div>
  ));
}

/** Every page below each other. Only those near what is in view are drawn. */
function Pages({
  total,
  ratio,
  width,
  scroller,
  goTo,
  onStatus,
}: {
  total: number;
  /** How high the first page is for its width, until each has its own. */
  ratio: number;
  width: number;
  scroller: RefObject<HTMLDivElement | null>;
  /** Gets what brings a page into view, for the links in the document. */
  goTo: Ref<(page: number) => void>;
  onStatus: (status: string) => void;
}) {
  const [drawAt] = useDebouncedValue(width, { wait: 120 });
  // Heights come from the document and are never measured, since a page that
  // still loads would move everything below it.
  const ratios = useRef(new Map<number, number>());
  const heightOf = (index: number) =>
    Math.round(width * (ratios.current.get(index) ?? ratio));
  const [hasDrawn, setHasDrawn] = useState(false);
  const virtualizer = useVirtualizer({
    count: total,
    getScrollElement: () => scroller.current,
    estimateSize: heightOf,
    gap,
    // The first thing that someone sees waits for nothing else.
    overscan: hasDrawn ? 2 : 0,
  });
  // Only what is wholly above moves what someone reads.
  virtualizer.shouldAdjustScrollPositionOnItemSizeChange = (
    { end },
    _,
    { scrollOffset },
  ) => end <= (scrollOffset ?? 0);
  const { scrollOffset, scrollRect } = virtualizer;
  const middle = (scrollOffset ?? 0) + (scrollRect?.height ?? 0) / 2;
  const items = virtualizer.getVirtualItems();
  const current =
    (items.findLast(({ start }) => start <= middle)?.index ?? 0) + 1;

  useEffect(
    () => onStatus(`Page ${current} of ${total}`),
    [onStatus, current, total],
  );
  useImperativeHandle(
    goTo,
    () => (page) => virtualizer.scrollToIndex(page - 1, { align: 'start' }),
    [virtualizer],
  );

  // Every height changes with the width, and the same place stays in view.
  const shownWidth = useRef(width);
  const resize = useEffectEvent((next: number) => {
    const offset = scroller.current?.scrollTop ?? 0;
    const larger = next / shownWidth.current;
    shownWidth.current = next;
    virtualizer.measure();
    virtualizer.scrollToOffset(offset * larger);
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
          <PdfPage
            number={index + 1}
            width={width}
            drawAt={drawAt}
            onRatio={(own) => {
              ratios.current.set(index, own);
              virtualizer.resizeItem(index, heightOf(index));
            }}
            onDrawn={() => setHasDrawn(true)}
          />
        </div>
      ))}
    </div>
  );
}

/** Shows a PDF. Text in it can be selected, and its links open elsewhere. */
export default function PdfPages({
  content,
  scroller,
  areaWidth,
  zoom,
  loading,
  onStatus,
}: {
  content: Blob;
  scroller: RefObject<HTMLDivElement | null>;
  areaWidth: number;
  zoom: number;
  loading: ReactNode;
  /** Hears where someone is in it. */
  onStatus: (status: string) => void;
}) {
  const goTo = useRef<(page: number) => void>(null);
  const [opened, setOpened] = useState<{
    content: Blob;
    total: number;
    ratio: number;
  }>();
  const width = Math.round(Math.min(areaWidth, widestPage) * zoom);

  return (
    <Document
      file={content}
      options={options}
      // A page that loads would otherwise take the others away meanwhile.
      suspense={false}
      onItemClick={({ pageNumber }) => goTo.current?.(pageNumber)}
      externalLinkTarget='_blank'
      externalLinkRel='noopener noreferrer'
      loading={loading}
      error={
        <p role='alert'>This PDF can’t be shown. You can still download it.</p>
      }
      onLoadSuccess={async (pdf) => {
        const first = await pdf.getPage(1);
        const { width, height } = first.getViewport({ scale: 1 });
        setOpened({ content, total: pdf.numPages, ratio: height / width });
      }}
    >
      {opened?.content === content && width > 0 ? (
        <Pages
          total={opened.total}
          ratio={opened.ratio}
          width={width}
          scroller={scroller}
          goTo={goTo}
          onStatus={onStatus}
        />
      ) : (
        loading
      )}
    </Document>
  );
}
