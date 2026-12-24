import { expect, it } from 'vite-plus/test';
import {
  findIcons,
  iconFile,
} from '../src/routes/_studio/projects/-utils/icon-names';

const pack = {
  names: ['circle-arrow-up', 'arrow-up', 'house', 'star'],
  aliases: { home: 'house' },
  iconsPerFile: 2,
};

it('finds icons by every word of a search and by their other names', () => {
  expect(findIcons(pack, '')).toEqual(pack.names);
  expect(findIcons(pack, 'Arrow up')).toEqual(['arrow-up', 'circle-arrow-up']);
  expect(findIcons(pack, 'home')).toEqual(['house']);
  expect(findIcons(pack, 'moon')).toEqual([]);
});

it('knows which file an icon is in', () => {
  expect(iconFile(pack, 'arrow-up')).toBe(0);
  expect(iconFile(pack, 'star')).toBe(1);
  expect(iconFile(pack, 'moon')).toBeUndefined();
});
