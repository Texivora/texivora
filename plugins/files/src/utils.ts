import { isPluginError } from '@texivora/plugin-sdk';
import type { ProjectFile } from './index';

const maximumBytes = 25 * 1024 * 1024;

/** `1.5 MB`, for people. */
export function sizeOf(bytes: number) {
  const [size, unit] =
    bytes < 1024 * 1024 ? [bytes / 1024, 'KB'] : [bytes / 1024 / 1024, 'MB'];

  return bytes < 1024
    ? `${bytes} bytes`
    : `${size < 10 ? size.toFixed(1) : Math.round(size)} ${unit}`;
}

/** `PDF`, from the end of its name. */
export function kindOf({ name }: Pick<ProjectFile, 'name'>) {
  return (name.split('.').at(-1) ?? '').toUpperCase();
}

/** Whether something that takes these types is for this one. */
export function takesType(accepted: readonly string[], contentType: string) {
  return accepted.some(
    (type) =>
      type === contentType ||
      (type.endsWith('/*') && contentType.startsWith(type.slice(0, -1))),
  );
}

/** Where a public file is on every site of its project. */
export function addressOf({ name }: Pick<ProjectFile, 'name'>, site = '') {
  return `${site}/files/${encodeURIComponent(name)}`;
}

/** The name of a chosen file, with only what names can have. */
export function nameOf({ name }: File) {
  return name
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} ._()-]+/gu, '-')
    .replace(/^[^\p{L}\p{N}]+/u, '');
}

/** Why a file can't be uploaded at all, before that is tried. */
export function problemOf({ size }: File) {
  if (size === 0) {
    return 'This file is empty.';
  }

  return size > maximumBytes ? 'A file can have up to 25 MB.' : undefined;
}

/** Gives someone a file to keep on their device. */
export function download(content: Blob, name: string) {
  const address = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.click();
  // The browser has started by then.
  setTimeout(() => URL.revokeObjectURL(address), 10_000);
}

/** Why something failed, in words for the person who asked for it. */
export function reasonOf(error: unknown) {
  return (
    (isPluginError(error) ? error.reason : undefined) ??
    'That did not work. Please try again.'
  );
}
