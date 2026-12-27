/**
 * Icons as plugins: how a pack is defined, checked, kept, changed and searched.
 * It draws nothing and knows no screen, server or storage; whoever calls it
 * decides what the icons are for. Reading packs from elsewhere has entry points
 * of its own, because it is large: `./open-packs` and `./svg-files`.
 */
export { findOpenPacks } from './open-packs/search';
export {
  addIcons,
  applyChange,
  type IconChange,
  noChange,
  toggleIcon,
} from './packs/change';
export {
  defineIconPack,
  editIconPack,
  iconChange,
  iconPackContents,
  iconPackDetails,
  type NewIconPack,
  newIconPack,
  nextVersion,
  ownDescription,
  replaceIcons,
  writeCredits,
} from './packs/define';
export {
  countFiles,
  findFile,
  iconsPerFile,
  type PackIndex,
  packFile,
  packIndex,
  splitIcons,
} from './packs/files';
export {
  type IconPackContent,
  IconPackError,
  maximumWorkspaceIcons,
  readIconPack,
  readUsableIcons,
} from './packs/read';
export { pickSamples } from './packs/samples';
export { findIcons, iconTitle } from './packs/search';
export { iconSubset } from './packs/subset';
export {
  type OnProgress,
  type PackStore,
  receiveIcons,
  sendIcons,
} from './packs/transfer';
export { drawSvgIcons, type SvgPack } from './svg-files/pack';
