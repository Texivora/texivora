import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@texivora/ui/components/avatar';
import { cn } from '@texivora/ui/lib/utils';

function monogram(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);

  return (
    words.map((word) => Array.from(word)[0]?.toUpperCase()).join('') || '?'
  );
}

export function ApplicationIcon({
  name,
  url,
  className,
}: {
  name: string;
  url: string | null;
  className?: string;
}) {
  return (
    <Avatar
      aria-hidden='true'
      className={cn('rounded-lg border bg-background text-sm', className)}
    >
      {url ? (
        <AvatarImage
          src={url}
          alt=''
          className='rounded-none object-contain p-[12%]'
        />
      ) : null}
      <AvatarFallback className='rounded-[inherit] bg-accent text-[length:inherit] font-semibold text-accent-foreground'>
        {monogram(name)}
      </AvatarFallback>
    </Avatar>
  );
}
