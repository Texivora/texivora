import { parseColors } from '@iconify/tools/lib/colors/parse';
import { cleanupSVGRoot } from '@iconify/tools/lib/svg/cleanup/root-svg';
import { SVG } from '@iconify/tools/lib/svg/index';
import { optimize } from 'svgo/browser';
import { drawingMarkup } from './markup';
import { IconPackError } from './pack';
import { openClips } from './svg-clips';

/** What an SVG file draws, as an icon of a pack. */
export type SvgIcon = {
  width: number;
  height: number;
  /** In the colors that the file has. */
  body: string;
  /** In the color of the text around it, if the file has only one color. */
  textBody?: string;
};

/** The largest file that is read, in characters. */
const maximumFile = 500_000;

function parse(file: string) {
  const { data } = optimize(file, {
    multipass: true,
    plugins: [
      openClips,
      {
        name: 'preset-default',
        params: {
          overrides: {
            // Colors have to be numbers, since names are not allowed.
            convertColors: { shortname: false },
            inlineStyles: { onlyMatchedOnce: false },
            removeUnknownsAndDefaults: {
              keepAriaAttrs: false,
              keepDataAttrs: false,
            },
          },
        },
      },
      'convertStyleToAttrs',
      'removeTitle',
      { name: 'removeAttrs', params: { attrs: 'class' } },
    ],
  });
  const svg = new SVG(data);
  cleanupSVGRoot(svg);

  return svg;
}

/** Each color it draws with, where black is also what has no color. */
function drawnColors(svg: SVG) {
  const { colors, hasUnsetColor } = parseColors(svg);
  const drawn = colors.flatMap((color) =>
    typeof color === 'object' &&
    (color.type === 'none' || color.type === 'transparent')
      ? []
      : [JSON.stringify(color)],
  );

  if (hasUnsetColor) {
    drawn.push(JSON.stringify({ type: 'rgb', r: 0, g: 0, b: 0, alpha: 1 }));
  }

  return new Set(drawn);
}

function useTextColor(svg: SVG) {
  parseColors(svg, {
    defaultColor: 'currentColor',
    callback: (_attribute, value, color) =>
      color?.type === 'none' || color?.type === 'transparent'
        ? value
        : 'currentColor',
  });
}

/** Its drawing, from the corner that icons start at. */
function drawing(svg: SVG) {
  const { left = 0, top = 0 } = svg.viewBox;
  const body = svg.getBody();
  const markup = drawingMarkup(
    left || top
      ? `<g transform="translate(${-left} ${-top})">${body}</g>`
      : body,
  );

  if (!markup) {
    throw new IconPackError('It uses effects that icons here cannot have.');
  }

  return markup;
}

/**
 * Reads an SVG file as design tools and icon sites write it, with styles,
 * titles and frames, and keeps only what it draws.
 */
export function readSvgIcon(file: string): SvgIcon {
  if (file.length > maximumFile) {
    throw new IconPackError('The file is too large for an icon.');
  }

  let svg: SVG;

  try {
    svg = parse(file);
  } catch {
    throw new IconPackError('It is not an SVG file that can be read.');
  }

  const { width, height } = svg.viewBox;
  const body = drawing(svg);

  if (drawnColors(svg).size !== 1) {
    return { width, height, body };
  }

  useTextColor(svg);

  return { width, height, body, textBody: drawing(svg) };
}
