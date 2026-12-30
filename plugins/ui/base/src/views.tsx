import { type DefinedViews, defineView } from '@texivora/plugin-sdk-react';
import {
  AppWindow,
  ChevronRight,
  Component,
  Database,
  FileText,
  History,
  ImageIcon,
  type LucideIcon,
  Palette,
  Plus,
  Puzzle,
  Server,
  Smartphone,
  Table2,
} from 'lucide-react';
import { Icon, type IconName } from './index';

const drawings: Record<IconName, LucideIcon> = {
  'chevron-right': ChevronRight,
  component: Component,
  database: Database,
  file: FileText,
  history: History,
  image: ImageIcon,
  palette: Palette,
  phone: Smartphone,
  plus: Plus,
  puzzle: Puzzle,
  server: Server,
  table: Table2,
  window: AppWindow,
};

function IconView({
  name,
  parts,
}: {
  name: IconName;
  parts: { root: string };
}) {
  const Drawing = drawings[name];

  return (
    <Drawing
      aria-hidden='true'
      size='1rem'
      className={parts.root}
      // Beside a long label, it keeps its size.
      style={{ flexShrink: 0 }}
    />
  );
}

/** What draws the parts that are more than elements, for the host. */
export const views: readonly DefinedViews[] = [defineView(Icon, IconView)];
