import type { LoaderIcon } from '@texivora/kernel';
import {
  Clock,
  Ellipsis,
  Hourglass,
  Loader,
  LoaderCircle,
  type LucideIcon,
  RefreshCw,
  Sparkles,
} from 'lucide-react';

/** How each loading indicator icon is drawn and named, and whether it spins. */
export const loaderIcons: Record<
  LoaderIcon,
  { icon: LucideIcon; label: string; spins: boolean }
> = {
  spinner: { icon: LoaderCircle, label: 'Spinner', spins: true },
  loader: { icon: Loader, label: 'Loader', spins: true },
  refresh: { icon: RefreshCw, label: 'Refresh', spins: true },
  hourglass: { icon: Hourglass, label: 'Hourglass', spins: false },
  clock: { icon: Clock, label: 'Clock', spins: false },
  dots: { icon: Ellipsis, label: 'Dots', spins: false },
  sparkles: { icon: Sparkles, label: 'Sparkles', spins: false },
};
