import { useEffect, useRef, useState } from 'react';
import {
  applySideClick,
  menuSides,
  selectAllSides,
  shiftSelectStep,
  sideClickMods,
} from './workingCopySelection';

type Mods = { shift: boolean; toggle: boolean };

type Api = {
  land: (path: string) => void;
  clear: () => void;
};

let api: Api | null = null;

/** Diff stepper and repo switch reach the mounted Working copy. Unmounted calls do nothing. */
export function landWorkingCopySelection(path: string) {
  api?.land(path);
}

export function clearWorkingCopySelection() {
  api?.clear();
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((path, index) => path === b[index]);
}

/**
 * Chosen Changes paths plus one primary. The set starts empty. Primary is taken
 * once from the dock cursor's path. Later dock writes are not read back.
 * The checkbox stays on the file.
 */
export function useWorkingCopySelection(
  seed: string | null,
  writePrimary: (path: string | null) => void,
) {
  const [selected, setSelected] = useState<string[]>([]);
  const [primary, setPrimary] = useState<string | null>(seed);
  const [edge, setEdge] = useState<string | null>(null);
  const locked = useRef(seed != null);
  const selectedRef = useRef(selected);
  const primaryRef = useRef(primary);
  const edgeRef = useRef(edge);
  selectedRef.current = selected;
  primaryRef.current = primary;
  edgeRef.current = edge;
  if (!locked.current && seed) {
    locked.current = true;
    primaryRef.current = seed;
    setPrimary(seed);
  }
  const writeRef = useRef(writePrimary);
  writeRef.current = writePrimary;

  const commit = (nextSelected: string[], nextPrimary: string | null, nextEdge: string | null) => {
    if (!sameList(selectedRef.current, nextSelected)) {
      locked.current = true;
      selectedRef.current = nextSelected;
      setSelected(nextSelected);
    }
    if (edgeRef.current !== nextEdge) {
      edgeRef.current = nextEdge;
      setEdge(nextEdge);
    }
    if (primaryRef.current !== nextPrimary) {
      locked.current = true;
      primaryRef.current = nextPrimary;
      setPrimary(nextPrimary);
      writeRef.current(nextPrimary);
    }
  };

  const land = (path: string) => {
    commit([path], path, null);
  };

  const clear = () => {
    commit([], null, null);
  };

  const click = (clicked: string, mods: Mods, visible: readonly string[]) => {
    const next = applySideClick(primaryRef.current, selectedRef.current, clicked, visible, mods);
    commit(next.selected, next.primary, mods.shift ? clicked : null);
    return next.primary;
  };

  const shiftStep = (direction: 1 | -1, visible: readonly string[]) => {
    const next = shiftSelectStep(primaryRef.current, selectedRef.current, direction, visible);
    if (!next) return false;
    commit(next.selected, primaryRef.current, next.edge);
    return true;
  };

  const selectAll = (visible: readonly string[]) => {
    commit(selectAllSides(visible), primaryRef.current, null);
  };

  const menu = (clicked: string) => {
    const decision = menuSides(selectedRef.current, clicked);
    if (decision.replace) land(clicked);
    return decision.paths;
  };

  const prune = (existing: readonly string[]) => {
    const live = new Set(existing);
    const seen = new Set<string>();
    const nextSelected: string[] = [];
    for (const path of selectedRef.current) {
      if (!live.has(path) || seen.has(path)) continue;
      seen.add(path);
      nextSelected.push(path);
    }
    const nextPrimary =
      primaryRef.current && live.has(primaryRef.current)
        ? primaryRef.current
        : (nextSelected[nextSelected.length - 1] ?? null);
    const nextEdge = edgeRef.current && live.has(edgeRef.current) ? edgeRef.current : null;
    commit(nextSelected, nextPrimary, nextEdge);
  };

  const apiRef = useRef({ land, clear });
  apiRef.current = { land, clear };
  useEffect(() => {
    const slot: Api = {
      land: (path) => apiRef.current.land(path),
      clear: () => apiRef.current.clear(),
    };
    api = slot;
    return () => {
      if (api === slot) api = null;
    };
  }, []);

  return {
    selected,
    primary,
    edge,
    land,
    clear,
    click,
    shiftStep,
    selectAll,
    menu,
    prune,
    sideClickMods,
  };
}
