import { cn } from '@texivora/ui/lib/utils';
import { MousePointer2 } from 'lucide-react';
import type { ComponentProps, CSSProperties } from 'react';

/** An element that is drawn on the canvas once the scroll reaches `at`. */
export function Drawn({
  at,
  className,
  children,
  ...props
}: ComponentProps<'div'> & { at: number }) {
  return (
    <div
      className={cn('demo-drawn', className)}
      style={{ '--at': at } as CSSProperties}
      {...props}
    >
      <div data-content=''>{children}</div>
      <div
        data-frame=''
        aria-hidden='true'
        className='outline-2 outline-brand-orange'
      >
        <MousePointer2 className='absolute -right-5 -bottom-5 size-5 fill-brand-ink text-white' />
      </div>
    </div>
  );
}
