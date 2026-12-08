import { useQuery } from '@tanstack/react-query';
import { defaultAppearance } from '@texivora/kernel';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@texivora/ui/components/avatar';
import { cn } from '@texivora/ui/lib/utils';
import {
  appearanceQueryOptions,
  iconShapeClasses,
} from '../../-utils/appearance';

function monogram(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);

  return (
    words.map((word) => Array.from(word)[0]?.toUpperCase()).join('') || '?'
  );
}

// Picks the text color with the higher contrast ratio.
function readableOn(color: string) {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(color.slice(start, start + 2), 16) / 255;

    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;

  return luminance > 0.179 ? '#000000' : '#ffffff';
}

export function ApplicationIcon({
  name,
  url,
  monogramColor,
  className,
}: {
  name: string;
  url: string | null;
  monogramColor: string | null;
  className?: string;
}) {
  const { data = defaultAppearance } = useQuery(appearanceQueryOptions);

  return (
    <Avatar
      aria-hidden='true'
      data-icon-shape={data.iconShape}
      className={cn(
        'border bg-background text-sm',
        className,
        iconShapeClasses[data.iconShape],
      )}
    >
      {url ? (
        <AvatarImage
          src={url}
          alt=''
          className='rounded-none object-contain p-[15%]'
        />
      ) : null}
      <AvatarFallback
        style={
          monogramColor
            ? {
                backgroundColor: monogramColor,
                color: readableOn(monogramColor),
              }
            : undefined
        }
        className='rounded-[inherit] bg-accent text-[length:inherit] font-semibold text-accent-foreground'
      >
        {monogram(name)}
      </AvatarFallback>
    </Avatar>
  );
}
