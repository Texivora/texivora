import { useMutation, useQuery } from '@tanstack/react-query';
import type { OpenFileProps } from '@texivora/files-plugin';
import { isPluginError } from '@texivora/plugin-sdk';
import { defineViews, lazyView } from '@texivora/plugin-sdk-react';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { Textarea } from '@texivora/ui/components/textarea';
import { Suspense, useEffect, useState } from 'react';
import { fileViewers } from './index';

// It is large and only works in a browser, so it loads once a PDF is there.
const PdfPages = lazyView(() => import('./pdf-pages'));

function Unreadable() {
  return (
    <p role='alert' className='p-4'>
      This file can’t be read right now. Please try again.
    </p>
  );
}

function ImageViewer({ file, load }: OpenFileProps) {
  const [address, setAddress] = useState<string>();
  const image = useQuery({
    queryKey: ['file-viewers', 'image', file.content],
    queryFn: load,
    staleTime: Number.POSITIVE_INFINITY,
  });

  useEffect(() => {
    if (!image.data) {
      return;
    }

    // Only types that hold nothing but a picture get here.
    const next = URL.createObjectURL(
      new Blob([image.data], { type: file.contentType }),
    );
    setAddress(next);

    return () => URL.revokeObjectURL(next);
  }, [image.data, file.contentType]);

  if (image.isError) {
    return <Unreadable />;
  }

  return address ? (
    <div className='grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center bg-muted/40 p-4'>
      <img src={address} alt={file.name} className='max-h-full max-w-full' />
    </div>
  ) : (
    <Skeleton className='m-4 flex-1' />
  );
}

function PdfViewer({ file, load }: OpenFileProps) {
  const pdf = useQuery({
    queryKey: ['file-viewers', 'pdf', file.content],
    queryFn: load,
    staleTime: Number.POSITIVE_INFINITY,
  });

  if (pdf.isError) {
    return <Unreadable />;
  }

  const loading = <Skeleton className='m-4 flex-1' />;

  return pdf.data ? (
    <Suspense fallback={loading}>
      <PdfPages name={file.name} content={pdf.data} />
    </Suspense>
  ) : (
    loading
  );
}

function TextEditor({
  file,
  text,
  save,
}: Pick<OpenFileProps, 'file' | 'save'> & { text: string }) {
  const [value, setValue] = useState(text);
  const saving = useMutation({
    // Its type is known from its name.
    mutationFn: async () => save?.(new Blob([value])),
  });

  return (
    <div className='flex min-h-0 flex-1 flex-col'>
      <Textarea
        aria-label={file.name}
        value={value}
        readOnly={!save || saving.isPending}
        spellCheck={false}
        className='min-h-0 flex-1 resize-none rounded-none border-0 p-4 font-mono text-sm shadow-none focus-visible:ring-0'
        onChange={({ target }) => setValue(target.value)}
      />
      {save && (
        <div className='flex items-center gap-3 border-t px-4 py-2'>
          <Button
            size='sm'
            disabled={value === text || value === '' || saving.isPending}
            onClick={() => saving.mutate()}
          >
            {saving.isPending && <Spinner />}
            Save
          </Button>
          {saving.isError && (
            <p role='alert' className='text-destructive'>
              {(isPluginError(saving.error) && saving.error.reason) ||
                'That was not saved. Please try again.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function TextViewer({ file, load, save }: OpenFileProps) {
  const text = useQuery({
    queryKey: ['file-viewers', 'text', file.content],
    queryFn: async () => (await load()).text(),
    staleTime: Number.POSITIVE_INFINITY,
  });

  if (text.isError) {
    return <Unreadable />;
  }

  return text.data === undefined ? (
    <Skeleton className='m-4 flex-1' />
  ) : (
    <TextEditor file={file} text={text.data} {...(save && { save })} />
  );
}

export const views = defineViews(fileViewers, {
  image: ImageViewer,
  pdf: PdfViewer,
  text: TextViewer,
});
