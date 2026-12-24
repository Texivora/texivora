import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import { cn } from '@texivora/ui/lib/utils';
import {
  Circle,
  Image,
  type LucideIcon,
  MousePointer2,
  Square,
  Type,
} from 'lucide-react';
import {
  type MotionStyle,
  type MotionValue,
  motion,
  useTransform,
} from 'motion/react';
import { useState } from 'react';
import { ClassTable } from './class-table';
import { potteryClasses } from './classes';
import { Dock, DockPanel } from './dock';
import { LookPicker } from './looks';
import { DemoPage } from './page';
import { narrowest, widest } from './page-width';
import { ResizablePage } from './resizable-page';
import { steps } from './steps';

const tools: LucideIcon[] = [MousePointer2, Square, Circle, Type, Image];
const screens = [
  { name: 'Phone', width: String(narrowest) },
  { name: 'Tablet', width: '65' },
  { name: 'Desktop', width: String(widest) },
];

/** One step's own progress. It ends early, so the result holds for a moment. */
function useStepProgress(progress: MotionValue<number>, step: number) {
  return useTransform(
    progress,
    [step / steps.length, (step + 0.75) / steps.length],
    [0, 1],
  );
}

/** A small working model of the editor, which the scroll plays. */
export function DemoStage({
  progress,
  step,
  className,
}: {
  progress: MotionValue<number>;
  step: number;
  className?: string;
}) {
  const [look, setLook] = useState('kiln');
  const [classes, setClasses] = useState(potteryClasses);
  const [width, setWidth] = useState<number | null>(null);
  const design = useStepProgress(progress, 0);
  const theme = useStepProgress(progress, 1);
  const content = useStepProgress(progress, 2);
  const publish = useStepProgress(progress, 3);

  return (
    <motion.div
      data-step={step}
      data-look={look}
      className={cn(
        'demo-stage flex flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl shadow-primary/15',
        className,
      )}
      // Motion sets custom properties, but its style type leaves them out.
      style={
        {
          '--design': design,
          '--theme': theme,
          '--content': content,
          '--publish': publish,
        } as MotionStyle
      }
    >
      <div className='flex h-11 shrink-0 items-center justify-between gap-3 border-b px-4 text-xs'>
        <span className='font-medium'>Home</span>
        <span className='demo-live flex items-center gap-2 rounded-full bg-muted px-3 py-1 font-medium'>
          <span className='size-2 rounded-full bg-emerald-600' />
          fernhill.texivora.app
        </span>
      </div>
      <div className='relative min-h-0 flex-1 overflow-hidden bg-muted bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[1rem_1rem] px-5 pt-5 sm:px-8 sm:pt-7'>
        <ResizablePage
          resizable={step === 3}
          width={width}
          onWidthChange={setWidth}
          className='min-h-full'
        >
          <DemoPage classes={classes} />
        </ResizablePage>
      </div>
      <Dock className='shrink-0'>
        <DockPanel active={step === 0} aria-hidden='true'>
          {tools.map((Tool, index) => (
            <span
              key={Tool.displayName}
              className={cn(
                'flex size-9 items-center justify-center rounded-lg',
                index === 1 && 'bg-primary text-primary-foreground',
              )}
            >
              <Tool className='size-4' />
            </span>
          ))}
        </DockPanel>
        <DockPanel active={step === 1}>
          <LookPicker value={look} onValueChange={setLook} />
        </DockPanel>
        <DockPanel active={step === 2}>
          <ClassTable
            classes={classes}
            onRename={(id, title) =>
              setClasses((current) =>
                current.map((item) =>
                  item.id === id ? { ...item, title } : item,
                ),
              )
            }
          />
        </DockPanel>
        <DockPanel active={step === 3}>
          <SegmentedControl
            aria-label='Screen size'
            value={String(width ?? narrowest)}
            onValueChange={(value) => setWidth(Number(value))}
          >
            {screens.map((screen) => (
              <SegmentedControlItem
                key={screen.name}
                value={screen.width}
                className='h-9 w-20 flex-none sm:w-22'
              >
                {screen.name}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </DockPanel>
      </Dock>
    </motion.div>
  );
}
