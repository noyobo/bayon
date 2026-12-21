declare const __BUILD_VERSION__: string;
declare const __BUILD_STAMP__: string;

declare module '*.css';

declare module '*.svg' {
  const src: string;
  export default src;
}
