import { useIsMobile } from '@texivora/ui/hooks/use-mobile';

/** What a page of the settings is for. Phones have its name in their bar. */
export function SettingsHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    !useIsMobile() && (
      <div className='space-y-1.5'>
        <h2 className='text-xl font-semibold tracking-tight'>{title}</h2>
        <p className='text-sm leading-relaxed text-muted-foreground'>
          {description}
        </p>
      </div>
    )
  );
}
