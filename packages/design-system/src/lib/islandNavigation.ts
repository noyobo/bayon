export type IslandDirection = 'up' | 'down' | 'left' | 'right';

export const ISLAND_NAVIGATION_REQUEST = 'island-navigation-request';

export type IslandNavigationRequest = {
  direction: IslandDirection;
  exitIsland?: boolean;
};

export function requestIslandNavigation(
  target: HTMLElement,
  direction: IslandDirection,
  options?: { exitIsland?: boolean },
) {
  target.dispatchEvent(
    new CustomEvent<IslandNavigationRequest>(ISLAND_NAVIGATION_REQUEST, {
      bubbles: true,
      detail: { direction, exitIsland: options?.exitIsland },
    }),
  );
}
