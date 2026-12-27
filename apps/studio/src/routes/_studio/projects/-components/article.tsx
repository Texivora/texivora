import { articleCss, articleHtml } from '@texivora/page-renderer/article';
import { cn } from '@texivora/ui/lib/utils';
import { type ComponentProps, useMemo } from 'react';

/** A formatted text as a site shows it. Its links open nothing in Studio. */
export function Article({
  text,
  className,
  ...props
}: { text: string } & Omit<ComponentProps<'div'>, 'children'>) {
  const html = useMemo(() => articleHtml(text), [text]);

  return (
    <>
      <style href='article' precedence='default'>
        {articleCss.join('\n')}
      </style>
      <div
        {...props}
        className={cn('article', className)}
        onClickCapture={(event) => event.preventDefault()}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: the reader escapes any HTML in the text and refuses links that run code.
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </>
  );
}
