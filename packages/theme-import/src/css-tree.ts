import type * as cssTree from 'css-tree';
// @ts-expect-error Its types only cover the main entry.
import generator from 'css-tree/generator';
// @ts-expect-error Its types only cover the main entry.
import parser from 'css-tree/parser';
// @ts-expect-error Its types only cover the main entry.
import walker from 'css-tree/walker';

// The main entry also loads data files from disk, which a Worker has none of.
export const generate: typeof cssTree.generate = generator;
export const parse: typeof cssTree.parse = parser;
export const walk: typeof cssTree.walk = walker;
