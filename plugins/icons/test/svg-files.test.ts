import { expect, it } from 'vite-plus/test';
import { readSvgIcon } from '../src/svg-files/icon';
import { iconNames } from '../src/svg-files/names';

function svg(content: string, attributes = 'viewBox="0 0 24 24"') {
  return `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${content}</svg>`;
}

it('draws a file with one color in the color of the text', () => {
  for (const file of [
    svg('<path d="M4 4h16v9z"/>'),
    svg(
      '<path stroke="#141B34" d="M4 4h16v9z"/>',
      'fill="none" width="24" height="24"',
    ),
    svg(
      '<style>.a{fill:red}</style><path class="a" d="M4 4h16v9z"/><g data-name="b"><circle class="a" cx="2" cy="2" r="1"/></g>',
    ),
    svg(
      '<path fill="rgb(1,2,3)" d="M4 4h16v9z"/><path fill="#010203" opacity=".4" d="M1 1h2v2z"/>',
    ),
  ]) {
    const { textBody } = readSvgIcon(file);

    expect(textBody).toContain('currentColor');
    expect(textBody).not.toMatch(/#|red|rgb/);
  }
});

it('keeps the colors of a file that has more of them', () => {
  const icon = readSvgIcon(
    svg('<path d="M4 4h16v9z"/><path fill="red" d="M1 1h2v2z"/>'),
  );

  expect(icon.body).toContain('fill="#f00"');
  expect(icon.textBody).toBeUndefined();
});

it('reads what design tools write around a drawing', () => {
  const framed = readSvgIcon(
    `<?xml version="1.0"?><!-- Made with a tool -->${svg(
      '<title>Home</title><g clip-path="url(#clip0)"><path d="M12 2L3 9V21H21V9Z" stroke="black"/></g><defs><clipPath id="clip0"><rect width="24" height="24" fill="white"/></clipPath></defs>',
      'width="24" height="24" viewBox="0 0 24 24" fill="none" class="x"',
    )}`,
  );
  const masked = readSvgIcon(
    svg(
      '<mask id="m" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="#D9D9D9"/></mask><g mask="url(#m)"><path d="M4 4h16v9z"/></g>',
    ),
  );

  expect(framed).toMatchObject({ width: 24, height: 24 });
  expect(framed.body).toMatch(
    /^<path [^>]*stroke="#000"[^>]*\/>$|^<g fill="none">/,
  );
  expect(masked.body).toBe('<path d="M4 4h16v9z"/>');
});

it('moves a drawing that starts elsewhere to the corner', () => {
  const { body, ...size } = readSvgIcon(
    svg(
      '<path fill="red" d="M0 0h2v2z"/><path d="M1 1h1v1z"/>',
      'viewBox="-5 -4 10 8"',
    ),
  );

  expect(body).toMatch(/^<g transform="translate\(5 4\)">/);
  expect(size).toEqual({ width: 10, height: 8 });
});

it('refuses files that do more than draw', () => {
  for (const file of [
    'text',
    '<html></html>',
    svg(''),
    svg('<script>alert(1)</script><path d="M4 4h16v9z"/>'),
    svg('<foreignObject><b>Hi</b></foreignObject>'),
    svg('<image href="https://example.com/a.png" width="9" height="9"/>'),
    svg('<text>Hi</text>'),
    svg(
      '<linearGradient id="g"><stop stop-color="red"/></linearGradient><path fill="url(#g)" d="M4 4h16v9z"/>',
    ),
    // This clip shows only a part, so the drawing would change without it.
    svg(
      '<clipPath id="c"><rect width="9" height="9"/></clipPath><path clip-path="url(#c)" d="M4 4h16v9z"/>',
    ),
  ]) {
    expect(() => readSvgIcon(file), file).toThrow();
  }
});

it('names icons after their files, and folders where it has to', () => {
  expect(
    iconNames([
      'pack/ArrowLeft.svg',
      'pack/Café menu@2x.SVG',
      'pack/solid/home.svg',
      'pack/outline/home.svg',
      'pack/24/solid/star.svg',
      'pack/20/solid/star.svg',
      'pack/24/outline/star.svg',
      'pack/arrow_left.svg',
      'pack/家.svg',
    ]),
  ).toEqual([
    'arrow-left',
    'cafe-menu-2x',
    'home-solid',
    'home-outline',
    'star-24-solid',
    'star-20-solid',
    'star-24-outline',
    undefined,
    undefined,
  ]);
});
