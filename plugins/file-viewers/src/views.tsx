import type { OpenFileProps } from '@texivora/files-plugin';
import { defineViews, lazyView } from '@texivora/plugin-sdk-react';
import {
  Viewer,
  ViewerArea,
  ViewerBar,
  ViewerLoading,
  ViewerProblem,
  ViewerStatus,
  ViewerZoom,
} from '@texivora/viewer-ui-plugin';
import { type ReactNode, Suspense, useEffect, useRef, useState } from 'react';
import { fileViewers } from './index';
import { TextViewer } from './text-viewer';
import { asBlob, useFileContent } from './use-file-content';

// It is large and only works in a browser, so it loads once a PDF is there.
const PdfPages = lazyView(() => import('./pdf-pages'));

const unreadable = 'This file can’t be read right now. Please try again.';

/** Loads what draws a file that someone is about to open. */
function Ready({ file: { contentType } }: OpenFileProps) {
  useEffect(() => {
    if (contentType === 'application/pdf') {
      // Where it is shown says why that is not possible.
      PdfPages.preload().catch(() => undefined);
    }
  }, [contentType]);

  return null;
}

/** An address for a picture that is there, while it is shown. */
function usePicture(content: Blob | undefined, type: string) {
  const [address, setAddress] = useState<string>();

  useEffect(() => {
    if (!content) {
      return;
    }

    // Only types that hold nothing but a picture get here.
    const next = URL.createObjectURL(new Blob([content], { type }));
    setAddress(next);

    return () => URL.revokeObjectURL(next);
  }, [content, type]);

  return address;
}

type Size = { width: number; height: number };

/** How wide a picture is at 100%, where all of it is in view. */
function fittedWidth(picture: Size, area: Size) {
  return (
    picture.width *
    Math.min(1, area.width / picture.width, area.height / picture.height)
  );
}

function ImageViewer({ file, load }: OpenFileProps) {
  const image = useFileContent(file, load, asBlob);
  const address = usePicture(image.data, file.contentType);
  const [area, setArea] = useState<Size>();
  const [picture, setPicture] = useState<Size>();
  const [broken, setBroken] = useState<string>();
  const [zoom, setZoom] = useState(1);
  const isBroken = address !== undefined && address === broken;

  if (image.isError || isBroken) {
    return (
      <ViewerProblem
        message={
          isBroken
            ? 'This picture can’t be shown. You can still download it.'
            : unreadable
        }
      />
    );
  }

  return (
    <Viewer>
      <ViewerBar>
        <ViewerZoom zoom={zoom} onZoom={setZoom} isDisabled={!picture} />
        <ViewerStatus
          message={picture ? `${picture.width} × ${picture.height}` : ''}
        />
      </ViewerBar>
      <ViewerArea
        label={file.name}
        onSize={setArea}
        css={{ root: 'display: flex;' }}
      >
        {!picture && <ViewerLoading />}
        {address && (
          <img
            src={address}
            alt={file.name}
            // Around a large one there is room on every side when it scrolls.
            className='m-auto block max-w-none shrink-0'
            hidden={!picture}
            style={{
              width: picture && area && fittedWidth(picture, area) * zoom,
            }}
            onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) =>
              setPicture({
                // An SVG without a size has none, and those are not here.
                width: naturalWidth || 1,
                height: naturalHeight || 1,
              })
            }
            onError={() => setBroken(address)}
          />
        )}
      </ViewerArea>
    </Viewer>
  );
}

function PdfViewer({ file, load }: OpenFileProps) {
  const pdf = useFileContent(file, load, asBlob);
  const scroller = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState<Size>();
  const [zoom, setZoom] = useState(1);
  const [status, setStatus] = useState('');

  if (pdf.isError) {
    return <ViewerProblem message={unreadable} />;
  }

  const loading: ReactNode = <ViewerLoading />;

  return (
    <Viewer>
      <ViewerBar>
        <ViewerZoom zoom={zoom} onZoom={setZoom} isDisabled={!status} />
        <ViewerStatus message={status} />
      </ViewerBar>
      <ViewerArea label={file.name} scroller={scroller} onSize={setArea}>
        {pdf.data && area ? (
          <Suspense fallback={loading}>
            <PdfPages
              content={pdf.data}
              scroller={scroller}
              areaWidth={area.width}
              zoom={zoom}
              loading={loading}
              onStatus={setStatus}
            />
          </Suspense>
        ) : (
          loading
        )}
      </ViewerArea>
    </Viewer>
  );
}

export const views = defineViews(fileViewers, {
  image: ImageViewer,
  pdf: PdfViewer,
  text: TextViewer,
  ready: Ready,
});
