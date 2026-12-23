import { Badge } from '@texivora/ui/components/badge';
import { cn } from '@texivora/ui/lib/utils';
import { SquareFunction } from 'lucide-react';
import type { ComponentProps } from 'react';

/**
 * A prop where its value goes in a text. It takes the text's own size, weight
 * and color, and looks like a prop whether it shows its name or a sample.
 */
export function PropBadge({
  name,
  words = name,
  className,
  ...props
}: Omit<ComponentProps<typeof Badge>, 'children'> & {
  name: string;
  /** What it shows in place of its name. */
  words?: string;
}) {
  const [first = ''] = /^\s*\S*/.exec(words) ?? [];

  return (
    <Badge
      variant='outline'
      title={name}
      data-prop-badge={name}
      className={cn(
        'inline rounded-[0.3em] border-primary/40 bg-primary/10 box-decoration-clone px-[0.3em] py-0 font-[inherit] text-[length:inherit] leading-[inherit] whitespace-pre-wrap text-inherit [&_svg]:mr-[0.2em] [&_svg]:inline [&_svg]:size-[0.85em] [&_svg]:align-[-0.1em]',
        className,
      )}
      {...props}
    >
      {/* A line can break inside a sample, but not after the icon. */}
      <span className='whitespace-nowrap'>
        <SquareFunction aria-hidden />
        {first}
      </span>
      {words.slice(first.length)}
    </Badge>
  );
}
