import { Input } from '@texivora/ui/components/input';
import { Spinner } from '@texivora/ui/components/spinner';
import { cn } from '@texivora/ui/lib/utils';
import { FileUp } from 'lucide-react';
import { useDropzone } from 'react-dropzone';

/** Where a theme file is dropped or chosen. */
export function ThemeFileDrop({
  reading,
  disabled,
  onFiles,
}: {
  reading: boolean;
  disabled: boolean;
  onFiles: (files: File[]) => void;
}) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    multiple: false,
    disabled,
    onDrop: (accepted, rejected) => {
      // Several files at once are all rejected.
      const files = [...accepted, ...rejected.map((item) => item.file)];

      if (files.length > 0) {
        onFiles(files);
      }
    },
  });

  return (
    <div
      {...getRootProps({
        role: 'button',
        'aria-label': 'Choose a theme file',
        className: cn(
          'flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-muted-foreground/50 px-4 py-8 text-center outline-none hover:bg-accent/50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
          isDragActive && 'border-primary bg-primary/5',
          disabled && 'pointer-events-none opacity-60',
        ),
      })}
    >
      <Input {...getInputProps({ 'aria-label': 'Theme file' })} />
      {reading ? (
        <Spinner className='mb-2 size-5' />
      ) : (
        <FileUp className='mb-2 size-5 text-muted-foreground' />
      )}
      <span className='text-sm font-medium'>
        Drop a file here, or click to choose one
      </span>
      <span className='text-xs text-muted-foreground'>
        A Texivora theme, design tokens or a CSS file
      </span>
    </div>
  );
}
