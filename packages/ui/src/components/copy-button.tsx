'use client';

import { Button } from '@texivora/ui/components/button';
import { Check, Copy } from 'lucide-react';
import { type ComponentProps, useEffect, useState } from 'react';

/** Copies `value`, and shows for a moment that it did. */
export function CopyButton({
  value,
  ...props
}: Omit<ComponentProps<typeof Button>, 'children' | 'onClick' | 'value'> & {
  value: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }

    const timer = setTimeout(() => setCopied(false), 2000);

    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      // The browser refused. The value beside the button can still be selected.
    }
  }

  return (
    <Button
      type='button'
      variant='ghost'
      size='icon-sm'
      {...props}
      onClick={() => void copy()}
    >
      {copied ? <Check /> : <Copy />}
    </Button>
  );
}
