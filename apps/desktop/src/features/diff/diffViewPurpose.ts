/** Purpose controls editing chrome; inline/split only controls reading layout. */
export type DiffViewPurpose = 'working' | 'review';

export function diffViewChrome(purpose: DiffViewPurpose) {
  return {
    showChangeBar: purpose === 'working',
    splitGutterPosition: purpose === 'working' ? ('inner' as const) : ('left' as const),
    staging: purpose === 'working',
  };
}
