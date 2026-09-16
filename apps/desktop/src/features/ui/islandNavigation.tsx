import {
  ISLAND_NAVIGATION_REQUEST,
  type IslandDirection,
  type IslandNavigationRequest,
} from '@angkorgit/design-system';
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';

export type { IslandDirection } from '@angkorgit/design-system';

export type RectLike = {
  top: number;
  right: number;
  bottom: number;
  left: number;
  width: number;
  height: number;
};

export type SpatialCandidate<T> = {
  value: T;
  rect: RectLike;
};

export function islandDirectionSequence(
  direction: IslandDirection,
): readonly [IslandDirection, IslandDirection] {
  if (direction === 'down') return ['down', 'right'];
  if (direction === 'right') return ['right', 'down'];
  if (direction === 'up') return ['up', 'left'];
  return ['left', 'up'];
}

const center = (rect: RectLike) => ({
  x: rect.left + rect.width / 2,
  y: rect.top + rect.height / 2,
});

const rangeGap = (aStart: number, aEnd: number, bStart: number, bEnd: number) => {
  if (aEnd < bStart) return bStart - aEnd;
  if (bEnd < aStart) return aStart - bEnd;
  return 0;
};

export function findDirectionalCandidate<T>(
  origin: RectLike,
  candidates: SpatialCandidate<T>[],
  direction: IslandDirection,
): T | null {
  const from = center(origin);
  let best: { value: T; score: number } | null = null;
  for (const candidate of candidates) {
    const to = center(candidate.rect);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const primary =
      direction === 'left' ? -dx : direction === 'right' ? dx : direction === 'up' ? -dy : dy;
    if (primary <= 1) continue;
    const horizontal = direction === 'left' || direction === 'right';
    const secondary = horizontal ? Math.abs(dy) : Math.abs(dx);
    const crossAxisGap = horizontal
      ? rangeGap(origin.top, origin.bottom, candidate.rect.top, candidate.rect.bottom)
      : rangeGap(origin.left, origin.right, candidate.rect.left, candidate.rect.right);
    // Prefer a candidate aligned with the requested axis over a closer diagonal.
    const score = (crossAxisGap > 0 ? 1_000_000 : 0) + primary + secondary * 0.35;
    if (!best || score < best.score) best = { value: candidate.value, score };
  }
  return best?.value ?? null;
}

export function findWrappedCandidate<T>(
  origin: RectLike,
  candidates: SpatialCandidate<T>[],
  direction: IslandDirection,
): T | null {
  if (candidates.length === 0) return null;
  const from = center(origin);
  const horizontal = direction === 'left' || direction === 'right';
  return (
    [...candidates].sort((a, b) => {
      const ac = center(a.rect);
      const bc = center(b.rect);
      const aPrimary = horizontal ? ac.x : ac.y;
      const bPrimary = horizontal ? bc.x : bc.y;
      const primary =
        direction === 'left' || direction === 'up' ? bPrimary - aPrimary : aPrimary - bPrimary;
      if (Math.abs(primary) > 1) return primary;
      const aSecondary = horizontal ? Math.abs(ac.y - from.y) : Math.abs(ac.x - from.x);
      const bSecondary = horizontal ? Math.abs(bc.y - from.y) : Math.abs(bc.x - from.x);
      return aSecondary - bSecondary;
    })[0]?.value ?? null
  );
}

export function findIslandCandidate<T>(
  origin: RectLike,
  candidates: SpatialCandidate<T>[],
  direction: IslandDirection,
): { value: T; direction: IslandDirection; wrapped: boolean } | null {
  for (const candidateDirection of islandDirectionSequence(direction)) {
    const beyondEdge = candidates.filter(({ rect }) => {
      if (candidateDirection === 'right') return rect.left >= origin.right - 1;
      if (candidateDirection === 'left') return rect.right <= origin.left + 1;
      if (candidateDirection === 'down') return rect.top >= origin.bottom - 1;
      return rect.bottom <= origin.top + 1;
    });
    const value = findDirectionalCandidate(origin, beyondEdge, candidateDirection);
    if (value !== null) return { value, direction: candidateDirection, wrapped: false };
  }
  const value = findWrappedCandidate(origin, candidates, direction);
  return value === null ? null : { value, direction, wrapped: true };
}

export function findIslandEntryCandidate<T>(
  origin: RectLike,
  candidates: Array<SpatialCandidate<T> & { entry?: boolean }>,
  direction: IslandDirection,
  wrapped: boolean,
): T | null {
  const declaredEntry = candidates.find((candidate) => candidate.entry);
  if (declaredEntry) return declaredEntry.value;
  return (
    (wrapped ? null : findDirectionalCandidate(origin, candidates, direction)) ??
    findWrappedCandidate(origin, candidates, direction)
  );
}

const targetSelector = [
  '[data-island-entry]',
  '[data-island-nav-item]',
  '[data-island-composite]',
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  '[contenteditable="true"]',
  '[role="button"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="tab"][tabindex]',
  '[role="table"][tabindex]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function isVisible(element: HTMLElement) {
  if (element.hidden || element.getAttribute('aria-hidden') === 'true') return false;
  if (element.getAttribute('aria-disabled') === 'true') return false;
  const style = getComputedStyle(element);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function islandOf(element: Element | null) {
  return element?.closest<HTMLElement>('[data-island]') ?? null;
}

function navigationTarget(element: Element | null, island: HTMLElement) {
  if (!(element instanceof HTMLElement)) return null;
  const explicit = element.closest<HTMLElement>('[data-island-nav-item]');
  if (explicit && island.contains(explicit)) return explicit;
  const composite = element.closest<HTMLElement>('[data-island-composite]');
  if (composite && island.contains(composite)) return composite;
  const target = element.closest<HTMLElement>(targetSelector);
  return target && island.contains(target) ? target : null;
}

function targetsOf(island: HTMLElement) {
  const targets = [...island.querySelectorAll<HTMLElement>(targetSelector)];
  return targets.filter((target, index) => {
    if (targets.indexOf(target) !== index || islandOf(target) !== island || !isVisible(target))
      return false;
    const composite = target.parentElement?.closest<HTMLElement>('[data-island-composite]');
    return !composite || composite === target;
  });
}

function isInteractionTarget(target: HTMLElement) {
  const tag = target.tagName;
  return (
    target.hasAttribute('data-island-interactive') ||
    target.hasAttribute('data-island-composite') ||
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable ||
    target.getAttribute('role') === 'textbox' ||
    target.getAttribute('role') === 'combobox'
  );
}

function overlayOwnsKeyboard() {
  return !!document.querySelector(
    '[data-command-palette-open], [data-panels-open], [data-recent-repos-open], [role="dialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"]',
  );
}

function directionOf(key: string): IslandDirection | null {
  if (key === 'ArrowUp') return 'up';
  if (key === 'ArrowDown') return 'down';
  if (key === 'ArrowLeft') return 'left';
  if (key === 'ArrowRight') return 'right';
  return null;
}

function rectCandidate(element: HTMLElement): SpatialCandidate<HTMLElement> {
  return { value: element, rect: element.getBoundingClientRect() };
}

export function IslandNavigationProvider({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const activeIslandRef = useRef<HTMLElement | null>(null);
  const activeTargetRef = useRef<HTMLElement | null>(null);
  const modeRef = useRef<'navigation' | 'interaction'>('navigation');
  const movingRef = useRef(false);
  const heldDirectionRef = useRef<IslandDirection | null>(null);
  const visitedIslandsRef = useRef(new Set<string>());

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const setMode = (mode: 'navigation' | 'interaction') => {
      modeRef.current = mode;
      const island = activeIslandRef.current;
      if (island) island.dataset.islandMode = mode;
    };

    const resetHeldTraversal = () => {
      heldDirectionRef.current = null;
      visitedIslandsRef.current.clear();
    };

    const setActive = (island: HTMLElement, target: HTMLElement | null) => {
      if (activeIslandRef.current !== island) {
        activeIslandRef.current?.removeAttribute('data-island-active');
        activeIslandRef.current?.removeAttribute('data-island-mode');
        activeIslandRef.current = island;
        island.dataset.islandActive = 'true';
      }
      if (activeTargetRef.current !== target) {
        activeTargetRef.current?.removeAttribute('data-island-active-item');
        activeTargetRef.current = target;
        if (target) {
          target.dataset.islandActiveItem = 'true';
        }
      }
      island.dataset.islandMode = modeRef.current;
    };

    const clearActive = () => {
      activeIslandRef.current?.removeAttribute('data-island-active');
      activeIslandRef.current?.removeAttribute('data-island-mode');
      activeTargetRef.current?.removeAttribute('data-island-active-item');
      activeIslandRef.current = null;
      activeTargetRef.current = null;
      modeRef.current = 'navigation';
      resetHeldTraversal();
    };

    const focusTarget = (island: HTMLElement, target: HTMLElement | null) => {
      setMode(target?.hasAttribute('data-island-auto-enter') ? 'interaction' : 'navigation');
      setActive(island, target);
      movingRef.current = true;
      (target ?? island).focus({ preventScroll: true });
      movingRef.current = false;
      target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };

    const moveToIsland = (island: HTMLElement, source: HTMLElement, direction: IslandDirection) => {
      const allIslands = [...root.querySelectorAll<HTMLElement>('[data-island]')].filter(
        (candidate) => candidate !== island && isVisible(candidate),
      );
      let islands = allIslands.filter(
        (candidate) => !visitedIslandsRef.current.has(candidate.dataset.islandId ?? ''),
      );
      if (islands.length === 0) {
        visitedIslandsRef.current.clear();
        const currentId = island.dataset.islandId;
        if (currentId) visitedIslandsRef.current.add(currentId);
        islands = allIslands;
      }
      const islandCandidates = islands.map(rectCandidate);
      const result = findIslandCandidate(
        island.getBoundingClientRect(),
        islandCandidates,
        direction,
      );
      if (!result) return;
      const destination = result.value;
      const destinationId = destination.dataset.islandId;
      if (destinationId) visitedIslandsRef.current.add(destinationId);
      const targets = targetsOf(destination);
      const entry = findIslandEntryCandidate(
        source.getBoundingClientRect(),
        targets.map((target) => ({
          ...rectCandidate(target),
          entry: target.hasAttribute('data-island-entry'),
        })),
        result.direction,
        result.wrapped,
      );
      focusTarget(destination, entry);
    };

    const moveFrom = (
      island: HTMLElement,
      source: HTMLElement,
      direction: IslandDirection,
      exitIsland = false,
    ) => {
      const next = exitIsland
        ? null
        : findDirectionalCandidate(
            source.getBoundingClientRect(),
            targetsOf(island)
              .filter((candidate) => candidate !== source)
              .map(rectCandidate),
            direction,
          );
      if (next) focusTarget(island, next);
      else moveToIsland(island, source, direction);
    };

    const onNavigationRequest = (event: Event) => {
      const request = event as CustomEvent<IslandNavigationRequest>;
      const sourceElement = event.target;
      if (!(sourceElement instanceof HTMLElement)) return;
      const island = islandOf(sourceElement);
      if (!island || !root.contains(island)) return;
      const source = navigationTarget(sourceElement, island) ?? sourceElement;
      setMode('navigation');
      setActive(island, source);
      moveFrom(island, source, request.detail.direction, request.detail.exitIsland);
    };

    const onFocusIn = (event: FocusEvent) => {
      const island = islandOf(event.target as Element);
      if (!island || !root.contains(island)) {
        clearActive();
        return;
      }
      const target = navigationTarget(event.target as Element, island);
      if (!movingRef.current && target)
        setMode(isInteractionTarget(target) ? 'interaction' : 'navigation');
      setActive(island, target);
    };

    const onPointerDown = (event: PointerEvent) => {
      const island = islandOf(event.target as Element);
      if (!island || !root.contains(island)) return;
      const target = navigationTarget(event.target as Element, island);
      setMode(target && isInteractionTarget(target) ? 'interaction' : 'navigation');
      setActive(island, target);
    };

    const onKeyDownCapture = (event: KeyboardEvent) => {
      const island = activeIslandRef.current;
      const target = activeTargetRef.current;
      if (!island || !target || overlayOwnsKeyboard()) return;
      const heldDirection = directionOf(event.key);
      if (
        heldDirection &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey &&
        heldDirectionRef.current !== heldDirection
      ) {
        heldDirectionRef.current = heldDirection;
        visitedIslandsRef.current.clear();
        const islandId = island.dataset.islandId;
        if (islandId) visitedIslandsRef.current.add(islandId);
      }
      if (modeRef.current === 'interaction' && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setMode('navigation');
        target.focus({ preventScroll: true });
        return;
      }
      if (modeRef.current !== 'navigation' || !isInteractionTarget(target)) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        setMode('interaction');
        const editor = target.matches('input, textarea, select, [contenteditable="true"]')
          ? target
          : target.hasAttribute('data-island-interactive')
            ? target.querySelector<HTMLElement>(
                'input, textarea, select, [contenteditable="true"], [tabindex="0"]',
              )
            : null;
        editor?.focus({ preventScroll: true });
        return;
      }
      if (
        !directionOf(event.key) &&
        event.key !== 'Tab' &&
        event.key !== 'Shift' &&
        event.key !== 'Control' &&
        event.key !== 'Alt' &&
        event.key !== 'Meta'
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (directionOf(event.key) === heldDirectionRef.current) resetHeldTraversal();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      if (overlayOwnsKeyboard() || modeRef.current === 'interaction') return;
      const direction = directionOf(event.key);
      if (!direction) return;

      const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      let island = islandOf(focused);
      if (!island) {
        if (focused && focused !== document.body && focused !== root) return;
        island =
          root.querySelector<HTMLElement>('[data-island-default]') ??
          root.querySelector<HTMLElement>('[data-island]');
      }
      if (!island || !root.contains(island)) return;
      const current =
        navigationTarget(focused, island) ??
        activeTargetRef.current ??
        targetsOf(island)[0] ??
        island;
      setActive(island, current === island ? null : current);

      event.preventDefault();
      moveFrom(island, current, direction);
    };

    document.addEventListener('focusin', onFocusIn);
    root.addEventListener('pointerdown', onPointerDown, true);
    root.addEventListener(ISLAND_NAVIGATION_REQUEST, onNavigationRequest);
    window.addEventListener('keydown', onKeyDownCapture, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('pointerdown', onPointerDown, true);
      root.removeEventListener(ISLAND_NAVIGATION_REQUEST, onNavigationRequest);
      window.removeEventListener('keydown', onKeyDownCapture, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  return (
    <div ref={rootRef} className="contents" data-island-navigation-root>
      {children}
    </div>
  );
}
