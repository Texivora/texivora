import type { ProjectTheme } from '@texivora/kernel';

type Color = ProjectTheme['colors'][number];
type Radius = ProjectTheme['radii'][number];
type TextStyle = ProjectTheme['textStyles'][number];

/** What tells an imported value apart, and where it belongs when known. */
type Imported<Role> = {
  /** Unique among the values of its kind. */
  key: string;
  name: string;
  /** The ID and role it had, in a theme exported from Texivora. */
  id?: string | undefined;
  role?: Role | undefined;
};

export type ImportedColor = Imported<Color['role']> &
  Pick<Color, 'light' | 'dark'>;
export type ImportedSpacing = Imported<undefined> & { value: number };
export type ImportedRadius = Imported<Radius['role']> & { value: number };
/** A text style may set only some of its fields, such as a size. */
export type ImportedTextStyle = Imported<TextStyle['role']> & {
  [Field in Exclude<keyof TextStyle, 'id' | 'name' | 'role'>]?:
    | TextStyle[Field]
    | undefined;
} & {
  /** The font the file asked for, when it is not one that every device has. */
  originalFont?: string | undefined;
  /** Whether the project it goes to does not have its font. */
  isFontMissing?: boolean | undefined;
};
/** A font, as the closest one Texivora offers. */
export type ImportedFont = Imported<undefined> & {
  family: TextStyle['fontFamily'];
  /** The font the file asked for. */
  original: string;
};

/** The design values read from a file, before they meet a theme. */
export type ImportedTheme = {
  colors: ImportedColor[];
  spacing: ImportedSpacing[];
  radii: ImportedRadius[];
  textStyles: ImportedTextStyle[];
  fonts: ImportedFont[];
  /** Without a dark version, a theme keeps its own dark colors. */
  hasDark: boolean;
  /** The colors a site is published in, in a theme exported from Texivora. */
  colorScheme?: ProjectTheme['colorScheme'] | undefined;
  /** The names of values a theme has no place for, or that can't be read. */
  leftOut: string[];
};
export type ImportedKind = Exclude<
  keyof ImportedTheme,
  'hasDark' | 'colorScheme' | 'leftOut'
>;
/** The imported value each token takes, by the token's ID. Others stay. */
export type ThemeMatches = Record<string, string>;
