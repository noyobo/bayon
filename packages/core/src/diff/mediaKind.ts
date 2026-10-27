import type { FileDiff } from '../git/types';

/**
 * A PDF diff renders each side as a document, not as text hunks. The flag is
 * optional so fixtures that predate media previews omit it without breaking.
 */
export function isPdfDiff(diff: Pick<FileDiff, 'isPdf'> | null | undefined): boolean {
  return diff?.isPdf === true;
}

/**
 * A font diff renders glyph samples from each side. Same optional-flag rule.
 */
export function isFontDiff(diff: Pick<FileDiff, 'isFont'> | null | undefined): boolean {
  return diff?.isFont === true;
}

/**
 * An audio diff renders a playable player from each side, fetched on demand
 * rather than shipped as base64 media bytes.
 */
export function isAudioDiff(diff: Pick<FileDiff, 'isAudio'> | null | undefined): boolean {
  return diff?.isAudio === true;
}

/**
 * A video diff renders a playable player from each side, fetched on demand.
 */
export function isVideoDiff(diff: Pick<FileDiff, 'isVideo'> | null | undefined): boolean {
  return diff?.isVideo === true;
}
