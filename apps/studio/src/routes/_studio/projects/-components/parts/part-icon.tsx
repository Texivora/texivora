import type { PartKind } from '@texivora/kernel';
import { cn } from '@texivora/ui/lib/utils';
import type { LucideProps } from 'lucide-react';
import { partDetails } from '../../-utils/parts';

/** The icon of a kind of part. */
export function PartIcon({
  kind,
  className,
  ...props
}: LucideProps & { kind: PartKind }) {
  const Icon = partDetails[kind].icon;

  return <Icon className={cn('size-4 shrink-0', className)} {...props} />;
}
