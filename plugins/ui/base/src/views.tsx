import { type DefinedViews, defineView } from '@texivora/plugin-sdk-react';
import {
  AppWindow,
  Bell,
  Bot,
  Boxes,
  ChevronRight,
  Clock,
  Component,
  CornerDownRight,
  Database,
  FileText,
  FolderOpen,
  Funnel,
  Globe,
  History,
  ImageIcon,
  Keyboard,
  Layers,
  LayoutGrid,
  ListX,
  type LucideIcon,
  Minus,
  Palette,
  Pause,
  Play,
  Plus,
  Puzzle,
  Search,
  Server,
  Smartphone,
  Square,
  Table2,
  Type,
  X,
} from 'lucide-react';
import { Icon, type IconName } from './index';

const drawings: Record<IconName, LucideIcon> = {
  bell: Bell,
  bot: Bot,
  boxes: Boxes,
  'chevron-right': ChevronRight,
  clock: Clock,
  component: Component,
  database: Database,
  file: FileText,
  filter: Funnel,
  folder: FolderOpen,
  globe: Globe,
  grid: LayoutGrid,
  history: History,
  image: ImageIcon,
  keyboard: Keyboard,
  layers: Layers,
  'list-x': ListX,
  minus: Minus,
  palette: Palette,
  pause: Pause,
  phone: Smartphone,
  play: Play,
  plus: Plus,
  puzzle: Puzzle,
  redirect: CornerDownRight,
  search: Search,
  server: Server,
  square: Square,
  table: Table2,
  text: Type,
  window: AppWindow,
  x: X,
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
