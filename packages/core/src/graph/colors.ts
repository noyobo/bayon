import { GRAPH_LANE_COUNT } from '../git/repoMark';

/** A coprime stride visits every hue while separating successive lane colors. */
const LANE_COLOR_STRIDE = 13;

export function laneColorIndex(color: number): number {
  const slot = ((color % GRAPH_LANE_COUNT) + GRAPH_LANE_COUNT) % GRAPH_LANE_COUNT;
  return (slot * LANE_COLOR_STRIDE) % GRAPH_LANE_COUNT;
}
