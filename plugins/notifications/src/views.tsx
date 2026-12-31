import { core, type Notice } from '@texivora/core-plugin';
import { defineViews, usePlugin } from '@texivora/plugin-sdk-react';
import { Toaster, toast } from '@texivora/ui/components/sonner';
import {
  type ComponentType,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
} from 'react';
import { notifications } from './index';

/** Says when its content gets another size. */
function Growing({
  onResize,
  children,
}: {
  onResize: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const resized = useEffectEvent(onResize);

  useEffect(() => {
    if (!ref.current) {
      return;
    }

    const observer = new ResizeObserver(() => resized());
    observer.observe(ref.current);

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className='text-foreground'>
      {children}
    </div>
  );
}

function isSame(one: Notice | undefined, other: Notice) {
  return JSON.stringify(one) === JSON.stringify(other);
}

function show(
  notice: Notice,
  Content: ComponentType<{ id: string }>,
  onClose: () => void,
) {
  const { id, type, title, description, stays, hasContent } = notice;

  toast[type](title, {
    id,
    duration:
      stays === 'until-closed' ? Number.POSITIVE_INFINITY : stays * 1000,
    onDismiss: onClose,
    onAutoClose: onClose,
    description: hasContent ? (
      // A toast measures itself only when it is given something new, and the
      // ones below it move by that.
      <Growing onResize={() => show(notice, Content, onClose)}>
        <Content id={id} />
      </Growing>
    ) : (
      description
    ),
    ...(hasContent && {
      // It is as high as what is in it, also while that opens.
      className: 'data-[expanded=true]:h-auto! data-[front=true]:h-auto!',
      classNames: { content: 'w-full', icon: 'mt-0.5 self-start' },
    }),
  });
}

function Notices({
  notices,
  content,
}: {
  notices: Notice[];
  content: ComponentType<{ id: string }>;
}) {
  const { action } = usePlugin(core);
  const shown = useRef(new Map<string, Notice>());
  const update = useEffectEvent(() => {
    const before = shown.current;
    shown.current = new Map(notices.map((notice) => [notice.id, notice]));

    for (const id of before.keys()) {
      if (!shown.current.has(id)) {
        toast.dismiss(id);
      }
    }

    for (const notice of notices) {
      if (!isSame(before.get(notice.id), notice)) {
        show(
          notice,
          content,
          () => void action('closeNotice', { id: notice.id }),
        );
      }
    }
  });

  useEffect(() => update(), [notices]);

  return (
    // Below both header bars, clear of the project's Publish button.
    <Toaster closeButton position='top-right' offset={{ top: 104 }} />
  );
}

export const views = defineViews(notifications, { notices: Notices });
