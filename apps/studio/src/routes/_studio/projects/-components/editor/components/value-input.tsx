import { findElement } from '@texivora/editor-plugin/elements';
import type {
  Component,
  ComponentProp,
  LinkValue,
  PropValue,
} from '@texivora/kernel';
import { elementSources, linkValue, sourceLinks } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import { Switch } from '@texivora/ui/components/switch';
import { useEffect, useId, useState } from 'react';
import { usePageElements } from '../../../-hooks/page-elements';
import { propBindingSlots } from '../../../-utils/component-props';
import { AssetPicker } from '../../assets/picker';
import { AssetThumbnail } from '../../assets/thumbnail';

/** One prop's value for a copy, as its kind takes it. */
export function PropInput({
  component,
  prop,
  value,
  onChange,
}: {
  component: Pick<Component, 'design'>;
  prop: ComponentProp;
  value: PropValue | null;
  onChange: (value: PropValue | null) => void;
}) {
  const id = useId();
  const elements = usePageElements();
  const placements = propBindingSlots(component.design, prop);

  /**
   * Whether what plugins draw only shows it as an image. A rule about an image
   * can look at an address too, which is then also shown as one.
   */
  function isElementImage({ id: propId }: ComponentProp) {
    const types = component.design.nodes.flatMap((node) => {
      const fields =
        node.type === 'plugin' ? findElement(elements, node)?.fields : [];

      return elementSources(node).flatMap(([name, from]) =>
        sourceLinks(from).some((link) => 'prop' in link && link.prop === propId)
          ? [fields?.find((field) => field.name === name)?.type]
          : [],
      );
    });

    return types.length > 0 && types.every((type) => type === 'image');
  }

  if (
    typeof value === 'boolean' ||
    (value === null && placements[0] === 'visible')
  ) {
    return (
      <div className='flex items-center justify-between gap-2'>
        <Label htmlFor={id} className='text-xs'>
          {prop.name}
        </Label>
        <Switch
          id={id}
          checked={value !== false}
          onCheckedChange={(checked) => onChange(checked)}
        />
      </div>
    );
  }

  if (
    typeof value === 'string' ||
    (value === null && placements[0] !== 'link')
  ) {
    return (
      <div className='flex flex-col gap-1'>
        <Label htmlFor={id} className='text-xs'>
          {prop.name}
        </Label>
        <Input
          id={id}
          value={typeof value === 'string' ? value : ''}
          maxLength={2000}
          className='h-7 text-xs'
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    );
  }

  return (
    <LinkInput
      id={id}
      label={prop.name}
      image={imageBound(component, prop) || isElementImage(prop)}
      value={typeof value === 'object' ? value : null}
      onChange={onChange}
    />
  );
}

/** Whether a link prop draws an image in its component's main design. */
function imageBound(component: Pick<Component, 'design'>, prop: ComponentProp) {
  return component.design.nodes.some(
    (node) => node.type === 'image' && node.bind?.link === prop.id,
  );
}

/** A link prop's value: a library image, or an address. */
function LinkInput({
  id,
  label,
  image,
  value,
  onChange,
}: {
  id: string;
  label: string;
  image: boolean;
  value: LinkValue | null;
  onChange: (value: LinkValue | null) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [url, setUrl] = useState(value?.type === 'url' ? value.url : '');
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setUrl(value?.type === 'url' ? value.url : '');
    setInvalid(false);
  }, [value]);

  if (image) {
    return (
      <div className='flex items-center justify-between gap-2'>
        <span className='mr-auto text-xs font-medium'>{label}</span>
        {value?.type === 'asset' && (
          <AssetThumbnail
            assetId={value.assetId}
            label={label}
            onRemove={() => onChange(null)}
          />
        )}
        <AssetPicker
          open={picking}
          onOpenChange={setPicking}
          onPick={(asset) => {
            setPicking(false);
            onChange({ type: 'asset', assetId: asset.assetId });
          }}
        >
          <Button type='button' size='sm' variant='outline' className='h-7'>
            {value?.type === 'asset' ? 'Replace' : 'Choose image'}
          </Button>
        </AssetPicker>
      </div>
    );
  }

  return (
    <div className='flex flex-col gap-1'>
      <Label htmlFor={id} className='text-xs'>
        {label}
      </Label>
      <Input
        id={id}
        type='url'
        value={url}
        placeholder='https://'
        aria-invalid={invalid}
        className='h-7 text-xs'
        onChange={(event) => {
          setUrl(event.target.value);
          setInvalid(false);
        }}
        onBlur={() => {
          const trimmed = url.trim();

          if (!trimmed) {
            onChange(null);
          } else {
            const parsed = linkValue.safeParse({ type: 'url', url: trimmed });
            setInvalid(!parsed.success);

            if (parsed.success) {
              onChange(parsed.data);
            }
          }
        }}
      />
      {invalid && (
        <p role='alert' className='text-destructive'>
          Enter a safe link, such as an https:// address.
        </p>
      )}
    </div>
  );
}
