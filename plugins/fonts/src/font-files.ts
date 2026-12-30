import type { UploadedFile } from './index';

export type ChosenFile = Pick<UploadedFile, 'weight' | 'isItalic'> & {
  file: File;
};

/** What people call each weight in the names of files. The longer ones first. */
const weightNames: [RegExp, UploadedFile['weight']][] = [
  [/variable|wght|\bvf\b/, '100 900'],
  [/extra-?light|ultra-?light/, '200'],
  [/semi-?bold|demi-?bold/, '600'],
  [/extra-?bold|ultra-?bold/, '800'],
  [/thin|hairline/, '100'],
  [/light/, '300'],
  [/medium/, '500'],
  [/bold/, '700'],
  [/black|heavy/, '900'],
];

/** What the name of a font file says about it, such as `Lora-BoldItalic`. */
export function describeFile(fileName: string) {
  const name = fileName.replace(/\.[^.]+$/, '');
  const words = name.toLowerCase();
  const digits = /(?:^|\D)([1-9]00)(?:\D|$)/.exec(words)?.[1];
  const [family = name] = name.split(/[-_[]/);

  return {
    family: family.replace(/(?<=[a-z])(?=[A-Z])/g, ' ').trim(),
    weight: (weightNames.find(([pattern]) => pattern.test(words))?.[1] ??
      digits ??
      '400') as UploadedFile['weight'],
    isItalic: /italic|oblique/.test(words),
  };
}

/** A file as text that an action can take. */
export async function base64Of(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const parts: string[] = [];

  // All at once is more arguments than a function can take.
  for (let start = 0; start < bytes.length; start += 0x8000) {
    parts.push(String.fromCharCode(...bytes.subarray(start, start + 0x8000)));
  }

  return btoa(parts.join(''));
}
