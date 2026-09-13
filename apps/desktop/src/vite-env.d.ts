declare const __GIT_HASH__: string;

declare module '*.css';

declare module '*.svg' {
  const src: string;
  export default src;
}
