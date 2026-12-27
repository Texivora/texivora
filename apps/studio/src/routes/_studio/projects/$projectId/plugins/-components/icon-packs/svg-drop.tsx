import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { cn } from '@texivora/ui/lib/utils';
import { FileUp } from 'lucide-react';
import { useRef } from 'react';
import { useDropzone } from 'react-dropzone';

/** Where SVG files, or a folder of them, are dropped or chosen. */
export function SvgDrop({
  onFiles,
  className,
}: {
  onFiles: (files: File[]) => void;
  className?: string;
}) {
  const folderInput = useRef<HTMLInputElement>(null);
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: (files) => {
      if (files.length > 0) {
        onFiles(files);
      }
    },
  });

  return (
    <div className='space-y-3'>
      <div
        {...getRootProps({
          role: 'button',
          'aria-label': 'Choose SVG files',
          className: cn(
            'flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-muted-foreground/50 px-4 py-12 text-center outline-none hover:bg-accent/50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
            isDragActive && 'border-primary bg-primary/5',
            className,
          ),
        })}
      >
        <Input {...getInputProps({ 'aria-label': 'SVG files' })} />
        <FileUp className='mb-2 size-5 text-muted-foreground' />
        <span className='text-sm font-medium'>
          Drop a folder or SVG files here, or click to choose files
        </span>
        <span className='text-xs text-muted-foreground'>
          Icons are named after their files. Unzip a download first.
        </span>
      </div>
      <Input
        ref={folderInput}
        type='file'
        aria-label='Folder of SVG files'
        webkitdirectory=''
        className='hidden'
        onChange={({ currentTarget }) => {
          const files = [...(currentTarget.files ?? [])];

          // So that the same folder can be chosen again.
          currentTarget.value = '';

          if (files.length > 0) {
            onFiles(files);
          }
        }}
      />
      <Button
        size='sm'
        variant='outline'
        className='cursor-pointer'
        onClick={() => folderInput.current?.click()}
      >
        Choose a folder
      </Button>
    </div>
  );
}
