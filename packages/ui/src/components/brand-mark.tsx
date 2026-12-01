import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';
import mark from '../assets/mark.svg';

export function BrandMark({ className, ...props }: ComponentProps<'img'>) {
  return (
    <img
      src={mark}
      alt=''
      className={cn('size-8 rounded-md', className)}
      {...props}
    />
  );
}
