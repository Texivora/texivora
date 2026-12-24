declare module 'virtual:plugin-files' {
  /** Reads the plugins' files by path, under the dev server only. */
  export const pluginFiles: Record<string, () => Promise<string>> | undefined;
}
