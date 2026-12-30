import {
  fontStack,
  type ProjectTheme,
  type ThemeScheme,
} from '@texivora/kernel';
import type { ThemeChange } from '@texivora/theme-import/proposal';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps, CSSProperties } from 'react';
import { tokenFor } from '../../-utils/theme';

type TextStyle = ProjectTheme['textStyles'][number];

/** What the sample page below shows, by role. */
const shownRoles = new Set([
  'background',
  'surface',
  'border',
  'text',
  'mutedText',
  'primary',
  'onPrimary',
  'heading1',
  'heading3',
  'body',
  'small',
  'button',
  'medium',
]);

/** The space around the sample page and its card. */
function previewSpace({ spacing }: ProjectTheme) {
  return spacing[Math.min(4, spacing.length - 1)];
}

/** Whether the sample page has an example of what a change is about. */
export function isInPreview(
  theme: ProjectTheme,
  { kind, id, before }: ThemeChange,
) {
  if (kind === 'spacing') {
    return previewSpace(theme)?.id === id;
  }

  return (
    typeof before === 'object' &&
    'role' in before &&
    before.role !== undefined &&
    shownRoles.has(before.role)
  );
}

function textStyle(token: TextStyle | undefined): CSSProperties {
  return token
    ? {
        fontFamily: fontStack(token.fontFamily),
        fontSize: token.fontSize,
        fontWeight: token.fontWeight,
        lineHeight: token.lineHeight,
        letterSpacing: token.letterSpacing,
      }
    : {};
}

/**
 * A sample page drawn with the theme in one scheme: the starter roles, so
 * a change shows before any page uses the token.
 */
export function ThemePreview({
  theme,
  scheme,
  className,
  ...props
}: ComponentProps<'figure'> & { theme: ProjectTheme; scheme: ThemeScheme }) {
  const color = (role: string) => tokenFor(theme.colors, role)?.[scheme];
  const radius = tokenFor(theme.radii, 'medium')?.value ?? 0;
  const space = previewSpace(theme)?.value;

  return (
    <figure
      data-scheme={scheme}
      className={cn('overflow-hidden rounded-lg border', className)}
      style={{
        background: color('background'),
        color: color('text'),
        padding: space ?? 24,
      }}
      {...props}
    >
      <figcaption className='sr-only'>
        {scheme === 'dark' ? 'Dark' : 'Light'} preview
      </figcaption>
      <p style={textStyle(tokenFor(theme.textStyles, 'heading1'))}>Heading</p>
      <p
        style={{
          ...textStyle(tokenFor(theme.textStyles, 'body')),
          color: color('mutedText'),
        }}
      >
        Body text on the background, in the muted color.
      </p>
      <div
        style={{
          marginTop: space ?? 24,
          padding: space ?? 24,
          background: color('surface'),
          border: `1px solid ${color('border') ?? 'transparent'}`,
          borderRadius: radius,
        }}
      >
        <p style={textStyle(tokenFor(theme.textStyles, 'heading3'))}>
          A card on the surface
        </p>
        <p style={textStyle(tokenFor(theme.textStyles, 'small'))}>
          Small text inside it.
        </p>
        <span
          data-preview='button'
          style={{
            ...textStyle(tokenFor(theme.textStyles, 'button')),
            display: 'inline-block',
            marginTop: 12,
            padding: '8px 16px',
            background: color('primary'),
            color: color('onPrimary'),
            borderRadius: tokenFor(theme.radii, 'small')?.value ?? 0,
          }}
        >
          Button
        </span>
      </div>
    </figure>
  );
}
