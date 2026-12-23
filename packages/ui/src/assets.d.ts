declare module '*.svg' {
  const url: string;
  export default url;
}

declare module '*?no-inline' {
  const url: string;
  export default url;
}

declare module '*?inline' {
  const url: string;
  export default url;
}

/** What Vite, which builds every app that uses this package, provides. */
interface ImportMetaEnv {
  readonly DEV: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
