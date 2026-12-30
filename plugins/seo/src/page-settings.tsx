import type { PageSettingsProps } from '@texivora/editor-plugin';
import { Field, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Textarea } from '@texivora/ui/components/textarea';
import { useId } from 'react';
import { ChosenImage, ImageButtons } from './image-choice';
import { PagePreviews } from './previews';
import { useSite } from './use-site';

function textOf(value: PageSettingsProps['values'][string] | undefined) {
  return typeof value === 'string' ? value : '';
}

/** How one page shows elsewhere. What it leaves empty is as its site has it. */
export function PageSettings({
  appId,
  pageName,
  isHome,
  siteName,
  siteDescription,
  address,
  values,
  onChange,
  imageUrl,
  imagePicker,
}: PageSettingsProps) {
  const id = useId();
  // Not everyone who edits pages can see it, so it can stay unknown.
  const { data: site } = useSite(appId);
  // As they are typed, so not checked or trimmed yet.
  const title = textOf(values.title);
  const description = textOf(values.description);
  const image = textOf(values.image);
  const siteTitle = site?.title || siteName;
  const usualTitle = isHome ? siteTitle : `${pageName} · ${siteTitle}`;
  const usualDescription = site?.description || siteDescription;
  const shownImage = image || site?.image;

  return (
    <div className='space-y-3'>
      <Field className='gap-1'>
        <FieldLabel htmlFor={`${id}-title`} className='text-xs'>
          Search title
        </FieldLabel>
        <Input
          id={`${id}-title`}
          value={title}
          maxLength={100}
          placeholder={usualTitle}
          onChange={(event) =>
            onChange({ ...values, title: event.target.value })
          }
        />
      </Field>
      <Field className='gap-1'>
        <FieldLabel htmlFor={`${id}-description`} className='text-xs'>
          Search description
        </FieldLabel>
        <Textarea
          id={`${id}-description`}
          value={description}
          maxLength={300}
          rows={3}
          placeholder={usualDescription || 'Uses the site’s description'}
          onChange={(event) =>
            onChange({ ...values, description: event.target.value })
          }
        />
      </Field>
      <div className='space-y-1'>
        <p className='text-xs font-medium'>Share image</p>
        <div className='flex items-center gap-3'>
          <ChosenImage
            src={shownImage ? imageUrl(shownImage) : undefined}
            className='aspect-[1.91] h-10'
          />
          <ImageButtons
            name='share image'
            value={image || null}
            onChange={(assetId) =>
              onChange({ ...values, image: assetId ?? '' })
            }
            imagePicker={imagePicker}
          />
        </div>
        {!image && (
          <p className='text-xs text-muted-foreground'>
            Links show the site’s share image, unless you choose one.
          </p>
        )}
      </div>
      <PagePreviews
        title={title.trim() || usualTitle}
        description={description.trim() || usualDescription}
        icon={site?.icon ? imageUrl(site.icon) : undefined}
        image={shownImage ? imageUrl(shownImage) : undefined}
        isListed={site?.isListed ?? true}
        address={address ?? 'Your site’s address'}
      />
    </div>
  );
}
