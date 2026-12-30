import {
  type PageFrame,
  pageFrame,
  pageFrames,
  withPageFrame,
} from '@texivora/kernel';
import { HostContent } from '@texivora/plugin-sdk-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@texivora/ui/components/select';
import { Switch } from '@texivora/ui/components/switch';
import {
  Laptop,
  type LucideIcon,
  Monitor,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { useInspector } from '../../routes/_studio/projects/-components/editor/inspector-context';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from '../../routes/_studio/projects/-components/editor/inspector-row';
import {
  InspectorSection,
  InspectorSectionTitle,
} from '../../routes/_studio/projects/-components/editor/inspector-section';
import { InspectorSelectTrigger } from '../../routes/_studio/projects/-components/editor/inspector-select-trigger';

const frameLabels: Record<PageFrame, string> = {
  desktop: 'Desktop',
  laptop: 'Laptop',
  tablet: 'Tablet',
  phone: 'Phone',
};

const frameIcons: Record<PageFrame, LucideIcon> = {
  desktop: Monitor,
  laptop: Laptop,
  tablet: Tablet,
  phone: Smartphone,
};

export function Responsive() {
  const { node, adapt } = useInspector();

  if (node.parentId !== null || !adapt) {
    return null;
  }

  return (
    <InspectorSection>
      <InspectorSectionTitle>Responsive</InspectorSectionTitle>
      <InspectorRow>
        <InspectorRowLabel>Adapt automatically</InspectorRowLabel>
        <InspectorRowControl>
          <Switch
            aria-label='Adapt automatically'
            checked={adapt.on}
            onCheckedChange={adapt.onChange}
          />
        </InspectorRowControl>
      </InspectorRow>
      <p className='text-xs text-muted-foreground'>
        {adapt.on
          ? 'Rows stack on phones, wide elements fit the screen, and large text and spacing shrink. Changes you make on Tablet or Phone win.'
          : 'Tablets and phones show this page as designed, scaled to fit, plus any changes you make there.'}
      </p>
    </InspectorSection>
  );
}

/** The page frame is the base design's, so it is only offered in the base. */
export function Frame() {
  const { node, document: page, visibility, onPageChange } = useInspector();

  if (
    node.parentId !== null ||
    node.type !== 'rectangle' ||
    visibility?.sizeClass
  ) {
    return null;
  }

  const frame = pageFrame(page);
  const FrameIcon = frame ? frameIcons[frame] : undefined;

  return (
    <InspectorSection>
      <InspectorSectionTitle>Frame</InspectorSectionTitle>
      <InspectorRow>
        <InspectorRowLabel>Device</InspectorRowLabel>
        <InspectorRowControl>
          <Select
            value={frame ?? ''}
            onValueChange={(value) => {
              if (value in pageFrames && onPageChange) {
                onPageChange(withPageFrame(page, value as PageFrame));
              }
            }}
          >
            <InspectorSelectTrigger aria-label='Page frame'>
              {/* Only the frame's name fits beside the label. */}
              <SelectValue
                placeholder={
                  node.width.mode === 'fixed'
                    ? `Custom ${node.width.value}`
                    : 'Custom'
                }
              >
                {frame && (
                  <span className='flex items-center gap-2'>
                    {FrameIcon && <FrameIcon className='size-4' />}
                    {frameLabels[frame]}
                  </span>
                )}
              </SelectValue>
            </InspectorSelectTrigger>
            <SelectContent className='min-w-56'>
              {(Object.keys(pageFrames) as PageFrame[]).map((key) => {
                const Icon = frameIcons[key];

                return (
                  <SelectItem
                    key={key}
                    value={key}
                    className='cursor-pointer whitespace-nowrap'
                  >
                    <Icon />
                    {frameLabels[key]}
                    <span className='text-muted-foreground'>
                      {pageFrames[key].width} × {pageFrames[key].height}
                    </span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </InspectorRowControl>
      </InspectorRow>
      <p className='pt-1 text-xs text-muted-foreground'>
        The frame is where the design starts. Published pages fill the window,
        and elements follow it as they are pinned.
      </p>
    </InspectorSection>
  );
}

/** What the page or the component itself has, such as its address. */
export function Details() {
  const { node, pageDetails } = useInspector();

  return node.parentId === null && <HostContent>{pageDetails}</HostContent>;
}
