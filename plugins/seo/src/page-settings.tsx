import {
  ActionRow,
  ActionRowAction,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import type { PageSettingsProps } from '@texivora/editor-plugin';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Textarea } from '@texivora/ui/components/textarea';
import { useId } from 'react';
import { ChosenImage, ImageButtons } from './image-choice';
import { PagePreviews } from './previews';
import { useSite } from './use-site';

function textOf(value: PageSettingsProps['values'][string] | undefined) {
  return typeof value === 'string' ? value : '';
}

/** Whether a value is the page's own, and what gives it the site's again. */
function Inheritance({
  id,
  name,
  isOwn,
  onInherit,
}: {
  /** For the field that it is about. */
  id?: string;
  name: string;
  isOwn: boolean;
  onInherit: () => void;
}) {
  return (
    <ActionRowDescription>
      {isOwn ? (
        <span className='flex items-center justify-between gap-2'>
          <span id={id}>Only for this page</span>
          <Button
            type='button'
            variant='link'
            size='sm'
            aria-label={`Inherit ${name}`}
            title={`Use the site’s ${name}`}
            className='h-auto cursor-pointer p-0 text-xs'
            onClick={onInherit}
          >
            Inherit
          </Button>
        </span>
      ) : (
        <span id={id}>Inherited from the site</span>
      )}
    </ActionRowDescription>
  );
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
      <ActionRow isSmall isStacked>
        <ActionRowTitle controlId={`${id}-title`}>Search title</ActionRowTitle>
        <ActionRowAction>
          <Input
            id={`${id}-title`}
            aria-describedby={`${id}-title-source`}
            value={title}
            maxLength={100}
            placeholder={usualTitle}
            onChange={(event) =>
              onChange({ ...values, title: event.target.value })
            }
          />
        </ActionRowAction>
        <Inheritance
          id={`${id}-title-source`}
          name='title'
          isOwn={title.trim() !== ''}
          onInherit={() => onChange({ ...values, title: '' })}
        />
      </ActionRow>
      <ActionRow isSmall isStacked>
        <ActionRowTitle controlId={`${id}-description`}>
          Search description
        </ActionRowTitle>
        <ActionRowAction>
          <Textarea
            id={`${id}-description`}
            aria-describedby={`${id}-description-source`}
            value={description}
            maxLength={300}
            rows={3}
            placeholder={usualDescription || 'Uses the site’s description'}
            onChange={(event) =>
              onChange({ ...values, description: event.target.value })
            }
          />
        </ActionRowAction>
        <Inheritance
          id={`${id}-description-source`}
          name='description'
          isOwn={description.trim() !== ''}
          onInherit={() => onChange({ ...values, description: '' })}
        />
      </ActionRow>
      <ActionRow isSmall>
        <ActionRowTitle>Share image</ActionRowTitle>
        <ActionRowAction>
          <ChosenImage
            src={shownImage ? imageUrl(shownImage) : undefined}
            className='aspect-[1.91] h-8'
          />
          <ImageButtons
            name='share image'
            value={image || null}
            isRemovable={false}
            onChange={(assetId) =>
              onChange({ ...values, image: assetId ?? '' })
            }
            imagePicker={imagePicker}
          />
        </ActionRowAction>
        <Inheritance
          name='share image'
          isOwn={image !== ''}
          onInherit={() => onChange({ ...values, image: '' })}
        />
      </ActionRow>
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
