import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@texivora/ui/components/avatar';

export function WorkspaceAvatar({
  name,
  imageUrl,
  className,
}: {
  name: string;
  imageUrl?: string | null | undefined;
  className?: string;
}) {
  return (
    <Avatar className={className}>
      {imageUrl ? (
        <AvatarImage
          src={imageUrl}
          alt={`${name} workspace image`}
          className='object-cover'
        />
      ) : null}
      <AvatarFallback className='rounded-lg bg-accent font-semibold text-accent-foreground'>
        {Array.from(name.trim())[0]?.toUpperCase() ?? '?'}
      </AvatarFallback>
    </Avatar>
  );
}
