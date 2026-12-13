import { cn } from '@texivora/ui/lib/utils';
import { type ComponentProps, createContext, useContext, useId } from 'react';

const SectionTitleId = createContext<string | undefined>(undefined);

/** A group of inspector rows, named by its InspectorSectionTitle. */
export function InspectorSection({
  className,
  ...props
}: ComponentProps<'section'>) {
  const titleId = useId();

  return (
    <SectionTitleId value={titleId}>
      <section
        // A given aria-label names the section instead of its title.
        aria-labelledby={props['aria-label'] ? undefined : titleId}
        className={cn('space-y-1 px-4 py-3', className)}
        {...props}
      />
    </SectionTitleId>
  );
}

export function InspectorSectionTitle({
  className,
  ...props
}: ComponentProps<'h3'>) {
  const id = useContext(SectionTitleId);

  return (
    <h3
      id={id}
      className={cn('pb-1 text-xs font-semibold', className)}
      {...props}
    />
  );
}
