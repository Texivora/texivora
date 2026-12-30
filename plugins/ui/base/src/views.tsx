import { type DefinedViews, defineView } from '@texivora/plugin-sdk-react';
import {
  AppWindow,
  Bot,
  Boxes,
  ChevronRight,
  Clock,
  Component,
  CornerDownRight,
  Database,
  FileText,
  FolderOpen,
  Globe,
  History,
  ImageIcon,
  Keyboard,
  Layers,
  LayoutGrid,
  type LucideIcon,
  Palette,
  Plus,
  Puzzle,
  Search,
  Server,
  Smartphone,
  Table2,
} from 'lucide-react';
import { Icon, type IconName } from './index';

const drawings: Record<IconName, LucideIcon> = {
  bot: Bot,
  boxes: Boxes,
  'chevron-right': ChevronRight,
  clock: Clock,
  component: Component,
  database: Database,
  file: FileText,
  folder: FolderOpen,
  globe: Globe,
  grid: LayoutGrid,
  history: History,
  image: ImageIcon,
  keyboard: Keyboard,
  layers: Layers,
  palette: Palette,
  phone: Smartphone,
  plus: Plus,
  puzzle: Puzzle,
  redirect: CornerDownRight,
  search: Search,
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
