import { core } from '@texivora/core-plugin';
import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { X } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { closeNotice, useNotices } from '../../-utils/notices';

function NoticeContent({ id }: { id: string }) {
  const notice = useNotices().find((other) => other.id === id);

  return notice?.content;
}

function PlainNotice({
  id,
  type,
  title,
  description,
  stays,
}: ReturnType<typeof useNotices>[number]) {
  useEffect(() => {
    if (stays === 'until-closed') {
      return;
    }

    const timer = setTimeout(() => closeNotice(id), stays * 1000);

    return () => clearTimeout(timer);
  }, [id, stays]);

  return (
    <Alert
      variant={type === 'error' ? 'destructive' : type}
      className='pointer-events-auto pr-10 shadow-md'
    >
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className='justify-items-stretch'>
        {description}
        <NoticeContent id={id} />
      </AlertDescription>
      <Button
        variant='ghost'
        size='icon-xs'
        aria-label='Close'
        className='absolute top-2 right-2'
        onClick={() => closeNotice(id)}
      >
        <X />
      </Button>
    </Alert>
  );
}

/** Without a plugin that shows them, or while it can't, as it says why. */
function PlainNotices() {
  const notices = useNotices();

  return (
    <div
      data-above-dialogs
      role='status'
      className='pointer-events-none fixed top-26 right-6 z-50 grid w-89 max-w-[calc(100vw-3rem)] gap-3'
    >
      {notices.map((notice) => (
        <PlainNotice key={notice.id} {...notice} />
      ))}
    </div>
  );
}

/** What happened, drawn by the first plugin that does. */
export function Notices() {
  const all = useNotices();
  const [drawn] = useContributions(core, 'notices');
  const props = useMemo(
    () => ({
      notices: all.map(({ content: _, onClose: __, ...notice }) => notice),
      content: NoticeContent,
    }),
    [all],
  );

  return drawn ? (
    <PluginView
      plugin={drawn.plugin}
      view={drawn.value.view}
      props={props}
      failed={<PlainNotices />}
    />
  ) : (
    <PlainNotices />
  );
}
