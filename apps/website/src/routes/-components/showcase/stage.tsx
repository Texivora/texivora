import { Text } from '@texivora/base-ui-plugin';
import {
  Sidebar,
  SidebarContent,
  SidebarGroupContent,
  SidebarHeader,
  SidebarItem,
} from '@texivora/sidebar-ui-plugin';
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
import { type MotionStyle, motion } from 'motion/react';
import { useState } from 'react';
import { ClassTable } from './class-table';
import type { PotteryClass } from './classes';
import { Dock, DockPanel } from './dock';
import { LookPicker } from './looks';
import { DemoPage } from './page';
import { narrowest, widest } from './page-width';
import { ProductHost } from './product-host';
import type { StageProgress } from './progress';
import { ResizablePage } from './resizable-page';
import { steps } from './steps';

const tools: LucideIcon[] = [MousePointer2, Square, Circle, Type, Image];
const screens = [
  { name: 'Phone', width: String(narrowest) },
  { name: 'Tablet', width: '65' },
  { name: 'Desktop', width: String(widest) },
];

/** What a visitor chose for the site, which every picture of it shows. */
export type Sample = { look: string; classes: PotteryClass[] };

/** A small working model of Studio, made of the plugins that Studio is. */
export function ProductStage({
  progress,
  step,
  sample: { look, classes },
  onSampleChange,
  onStepChange,
  className,
}: {
  progress: StageProgress;
  step: number;
  sample: Sample;
  onSampleChange: (sample: Sample) => void;
  onStepChange: (step: number) => void;
  className?: string;
}) {
  const [width, setWidth] = useState<number | null>(null);
  // Before the first step, someone is at the page too.
  const open = Math.max(step, 0);

  return (
    <motion.div
      role='group'
      aria-label='A small working model of Texivora'
      data-step={step}
      data-look={look}
      className={cn(
        'demo-stage @container flex h-full w-full flex-col overflow-hidden rounded-2xl border bg-card text-foreground shadow-2xl shadow-black/25',
        className,
      )}
      // Motion sets custom properties, but its style type leaves them out.
      style={
        {
          '--design': progress.design,
          '--theme': progress.theme,
          '--content': progress.content,
          '--lift': progress.lift,
          '--publish': progress.publish,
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
      <div className='flex min-h-0 flex-1'>
        {/* Where the stage stays in view, this is how a keyboard gets to each step. */}
        <div className='hidden w-36 shrink-0 border-r p-3 @min-[40rem]:block @min-[40rem]:w-44 follows:block'>
          <ProductHost>
            <Sidebar>
              <SidebarHeader css={{ root: 'margin-bottom: 0.25rem;' }}>
                <Text
                  content='Fernhill Pottery'
                  css={{ root: 'padding-inline: 0.25rem; font-weight: 600;' }}
                />
              </SidebarHeader>
              <SidebarContent>
                <SidebarGroupContent
                  css={{
                    root: 'display: grid; gap: 0.125rem; margin: 0; padding: 0; border: 0;',
                  }}
                >
                  {steps.map(({ id, screen, icon }, index) => (
                    <SidebarItem
                      key={id}
                      label={screen}
                      icon={icon}
                      isActive={index === open}
                      onPress={() => onStepChange(index)}
                    />
                  ))}
                </SidebarGroupContent>
              </SidebarContent>
            </Sidebar>
          </ProductHost>
        </div>
        <div className='flex min-w-0 flex-1 flex-col'>
          <div className='relative min-h-0 flex-1 overflow-hidden bg-muted bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[1rem_1rem] px-5 pt-5'>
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
            <DockPanel active={open === 0} aria-hidden='true'>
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
            <DockPanel active={open === 1}>
              <LookPicker
                value={look}
                onValueChange={(next) =>
                  onSampleChange({ look: next, classes })
                }
              />
            </DockPanel>
            <DockPanel active={open === 2}>
              <ClassTable
                classes={classes}
                onRename={(id, title) =>
                  onSampleChange({
                    look,
                    classes: classes.map((item) =>
                      item.id === id ? { ...item, title } : item,
                    ),
                  })
                }
              />
            </DockPanel>
            <DockPanel active={open === 3}>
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
        </div>
      </div>
    </motion.div>
  );
}
