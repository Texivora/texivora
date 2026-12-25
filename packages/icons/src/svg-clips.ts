import type { CustomPlugin, XastElement, XastRoot } from 'svgo/browser';

type Frame = { left: number; top: number; right: number; bottom: number };

function* elements(parent: XastRoot | XastElement): Generator<XastElement> {
  for (const child of parent.children) {
    if (child.type === 'element') {
      yield child;
      yield* elements(child);
    }
  }
}

function readFrame({ attributes }: XastElement): Frame | undefined {
  const [left, top, width, height] = (
    attributes.viewBox ??
    `0 0 ${Number.parseFloat(attributes.width ?? '')} ${Number.parseFloat(attributes.height ?? '')}`
  )
    .trim()
    .split(/[\s,]+/)
    .map(Number);

  return left !== undefined && top !== undefined && width && height
    ? { left, top, right: left + width, bottom: top + height }
    : undefined;
}

/** Whether a clip or mask shows all of the frame, so it changes nothing. */
function showsAll({ name, attributes, children }: XastElement, frame: Frame) {
  const [shape, ...others] = children.filter(
    (child): child is XastElement => child.type === 'element',
  );

  if (
    shape?.name !== 'rect' ||
    others.length > 0 ||
    shape.attributes.transform ||
    attributes.transform ||
    attributes.clipPathUnits === 'objectBoundingBox' ||
    attributes.maskContentUnits === 'objectBoundingBox'
  ) {
    return false;
  }

  const { x = 0, y = 0, width, height, rx, fill = '' } = shape.attributes;

  return (
    !rx &&
    Number(x) <= frame.left &&
    Number(y) <= frame.top &&
    Number(x) + Number(width) >= frame.right &&
    Number(y) + Number(height) >= frame.bottom &&
    // A mask shows what is white, or what is filled at all.
    (name === 'clipPath' ||
      /mask-type:\s*alpha/.test(attributes.style ?? '') ||
      /^(?:white|#fff|#ffffff)$/i.test(fill))
  );
}

/**
 * Takes out clips and masks of the whole frame. Design tools add one to every
 * icon they export, and icons can't have any.
 */
export const openClips: CustomPlugin = {
  name: 'openClips',
  fn: (root) => {
    const all = [...elements(root)];
    const frame = all[0] && readFrame(all[0]);

    if (!frame) {
      return {};
    }

    const open = new Set(
      all
        .filter(
          (element) =>
            (element.name === 'clipPath' || element.name === 'mask') &&
            showsAll(element, frame),
        )
        .map(({ attributes }) => `url(#${attributes.id})`),
    );

    for (const { attributes } of all) {
      for (const name of ['clip-path', 'mask']) {
        if (open.has(attributes[name]?.replaceAll(/["']/g, '') ?? '')) {
          delete attributes[name];
        }
      }
    }

    return {};
  },
};
