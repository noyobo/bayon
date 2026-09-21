/**
 * Focus *requests* (ADR-0015): stores bump a seq; panes consume once.
 * DOM focus stays outside Zustand — this module is only the request channel.
 */
export const focusRequests = {
  inspectorConsumed: 0,
  commitSummaryConsumed: 0,
};

export type FocusRequestKind = 'inspector' | 'commitSummary';

/** True when this seq is new and should run focus; advances the consumed mark. */
export function consumeFocusRequest(kind: FocusRequestKind, seq: number): boolean {
  if (kind === 'inspector') {
    if (seq === focusRequests.inspectorConsumed) return false;
    focusRequests.inspectorConsumed = seq;
    return true;
  }
  if (seq === focusRequests.commitSummaryConsumed) return false;
  focusRequests.commitSummaryConsumed = seq;
  return true;
}
