import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  type ConflictBlock,
  type ConflictPick,
  type ConflictSide,
  mergeCommitMessage,
  mergeConflictPaths,
  normalizePicks,
  pairSides,
  parseConflicts,
} from '@bayon/core';
import { demoConflictFile, demoConflicts, demoMergeMessage } from '@/core/demo';
import { COMMENT_STATE_LINE_CAP, commentStates } from '@/shared/highlight';

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');

describe('pairSides', () => {
  it('uses a stronger later match instead of the first plausible line', () => {
    expect(
      pairSides(
        ['return cache.get(userId);', 'flush queue task();'],
        ['return cache.set(userId);', 'return cache.get(userId, fallback);', 'render frame now();'],
      ),
    ).toEqual([
      { a: null, b: 0 },
      { a: 0, b: 1 },
      { a: 1, b: null },
      { a: null, b: 2 },
    ]);
  });
  it('keeps changed lines side by side so a word diff has something to compare', () => {
    // The old model was a plain index zip; one changed line still has to stay one row.
    expect(pairSides(['const a = 1;'], ['const a = 2;'])).toEqual([{ a: 0, b: 0 }]);
  });

  it('anchors on identical lines instead of sliding the whole side down', () => {
    const ours = ['open()', 'work()', 'close()'];
    const theirs = ['guard()', 'open()', 'work()', 'close()'];
    expect(pairSides(ours, theirs)).toEqual([
      { a: null, b: 0 },
      { a: 0, b: 1 },
      { a: 1, b: 2 },
      { a: 2, b: 3 },
    ]);
  });

  it('pairs a similar line across an unrelated insertion', () => {
    const ours = ['function load(id) {', '  return db.get(id);'];
    const theirs = [
      'function load(userId) {',
      '  logger.info(userId);',
      '  return db.get(userId);',
    ];
    expect(pairSides(ours, theirs)).toEqual([
      { a: 0, b: 0 },
      { a: null, b: 1 },
      { a: 1, b: 2 },
    ]);
  });

  it('leaves a dissimilar run unpaired', () => {
    const ours = ['head', 'x1', 'x2', 'x3', 'tail'];
    const theirs = ['head', 'y1', 'tail'];
    expect(pairSides(ours, theirs)).toEqual([
      { a: 0, b: 0 },
      { a: 1, b: null },
      { a: 2, b: null },
      { a: 3, b: null },
      { a: null, b: 1 },
      { a: 4, b: 2 },
    ]);
  });

  it('handles an empty side and two empty sides', () => {
    expect(pairSides([], ['only'])).toEqual([{ a: null, b: 0 }]);
    expect(pairSides(['only'], [])).toEqual([{ a: 0, b: null }]);
    expect(pairSides([], [])).toEqual([]);
  });

  it('degrades to a plain zip past the cell cap', () => {
    const ours = Array.from({ length: 700 }, (_, i) => `a${i}`);
    const theirs = Array.from({ length: 600 }, (_, i) => `b${i}`);
    const start = performance.now();
    const pairs = pairSides(ours, theirs);
    expect(performance.now() - start).toBeLessThan(200);
    expect(pairs).toHaveLength(700);
    expect(pairs[0]).toEqual({ a: 0, b: 0 });
    expect(pairs[699]).toEqual({ a: 699, b: null });
  });

  it('never drops a line from either side', () => {
    const ours = ['a', 'b', 'c', 'd'];
    const theirs = ['b', 'x', 'd', 'e'];
    const pairs = pairSides(ours, theirs);
    expect(pairs.flatMap((p) => (p.a === null ? [] : [ours[p.a]])).sort()).toEqual(ours);
    expect(pairs.flatMap((p) => (p.b === null ? [] : [theirs[p.b]])).sort()).toEqual(
      [...theirs].sort(),
    );
  });
});

describe('normalizePicks', () => {
  // The resolver pushes onto an already-normalized array, so the tests take the same route.
  const take = (picks: ConflictPick[], side: ConflictSide, lines: number[]) =>
    normalizePicks([...picks, ...lines.map((line) => ({ side, line }))]);

  it('writes the side that was taken first, first', () => {
    const currentFirst = take(take([], 'current', [0, 1]), 'incoming', [0]);
    expect(currentFirst.map((p) => p.side)).toEqual(['current', 'current', 'incoming']);

    const incomingFirst = take(take([], 'incoming', [0]), 'current', [0, 1]);
    expect(incomingFirst.map((p) => p.side)).toEqual(['incoming', 'current', 'current']);
  });

  it('keeps file order inside a side whatever order the lines were clicked', () => {
    expect(take([], 'current', [2, 0, 1]).map((p) => p.line)).toEqual([0, 1, 2]);
  });

  it('promotes the other side once the leading one is dropped', () => {
    const both = take(take([], 'current', [0]), 'incoming', [0]);
    const dropped = normalizePicks(both.filter((p) => p.side !== 'current'));
    expect(take(dropped, 'current', [0]).map((p) => p.side)).toEqual(['incoming', 'current']);
  });

  it('handles no picks', () => {
    expect(normalizePicks([])).toEqual([]);
  });
});

describe('commentStates', () => {
  it('carries a block comment across the lines it spans', () => {
    const states = commentStates(['/**', ' * doc', ' */', 'code()'], 'typescript');
    expect(states).toEqual([false, true, true, false]);
  });

  it('returns nothing for a language without block comments', () => {
    expect(commentStates(['# comment', 'code'], 'python')).toEqual([]);
    expect(commentStates(['code'], null)).toEqual([]);
  });

  it('returns nothing past the line cap rather than walking the whole file', () => {
    const lines = Array.from({ length: COMMENT_STATE_LINE_CAP + 1 }, () => 'let x = 1;');
    expect(commentStates(lines, 'typescript')).toEqual([]);
  });
});

describe('demo conflict fixtures', () => {
  it('carries a block whose sides share lines, so the pairing is visible in demo mode', () => {
    const blocks = parseConflicts(demoConflictFile('src/features/graph/laneColors.ts'));
    const shared = blocks.filter(
      (b): b is ConflictBlock =>
        b.kind === 'conflict' && b.current.some((line) => b.incoming.includes(line)),
    );
    expect(shared.length).toBeGreaterThan(0);

    // The shared lines have to anchor, with the extra one sitting opposite a gap.
    const block = shared[0];
    const pairs = pairSides(block.current, block.incoming);
    expect(pairs.some((p) => p.a !== null && p.b === null)).toBe(true);
    for (const pair of pairs) {
      if (pair.a === null || pair.b === null) continue;
      expect(block.current[pair.a]).toBe(block.incoming[pair.b]);
    }
  });

  it('carries two-sided blocks, so pick order is visible in demo mode', () => {
    // Order only shows up when both sides contribute lines. laneColors.ts also has a
    // one-sided block on purpose (Incoming deletes the section), so this asks for at
    // least one two-sided block per file rather than all of them.
    for (const file of demoConflicts()) {
      const conflicts = parseConflicts(demoConflictFile(file)).filter(
        (b): b is ConflictBlock => b.kind === 'conflict',
      );
      expect(conflicts.length).toBeGreaterThan(0);
      expect(conflicts.some((b) => b.current.length > 0 && b.incoming.length > 0)).toBe(true);
    }
  });

  it('carries a diff3 base so the ancestor is visible above the two sides', () => {
    const blocks = parseConflicts(demoConflictFile('src/features/graph/laneColors.ts'));
    const withBase = blocks.filter(
      (b): b is ConflictBlock => b.kind === 'conflict' && !!b.base && b.base.length > 0,
    );
    expect(withBase.length).toBeGreaterThan(0);
    expect(withBase[0]?.base?.[0]).toContain('palette[lane.index');
  });
});

describe('conflict view wiring', () => {
  const src = read('apps/desktop/src/features/conflicts/ConflictResolver.tsx');

  it('reserves the shared native traffic-light gutter on macOS', () => {
    const header = src.slice(src.indexOf('<header'), src.indexOf('</header>'));
    expect(header).toContain("isMac && 'pl-titlebar-controls'");
    expect(header).toContain('px-4');
    expect(read('apps/desktop/src/components/TitleBarOverlay.tsx')).toContain(
      'w-titlebar-controls',
    );
    expect(read('packages/design-system/src/tokens/layout.css')).toContain(
      '--titlebar-controls-inset: 78px',
    );
    expect(read('packages/design-system/src/theme.css')).toContain(
      '--spacing-titlebar-controls: var(--titlebar-controls-inset)',
    );
    expect(read('packages/design-system/src/tokens/themes/line.css')).not.toContain(
      '--titlebar-controls-inset',
    );
  });

  it('pairs the two sides instead of zipping by index', () => {
    expect(src).toContain('pairSides(blk.current, blk.incoming)');
    expect(src).not.toContain('Math.max(blk.current.length');
  });

  it('paints every code line through the shared highlighter', () => {
    expect(src).toContain('useFileLanguage(file');
    expect(src).toContain('commentStates(');
    expect(src).toContain('highlightedLineHtml(');
    expect(src).toContain("side: side === 'current' ? 'old' : 'new'");
    expect(src).toContain('lineBg(');
    expect(src).toContain('block.base');
    expect(src).toContain('>Base</div>');
    expect(src).toContain('border-l-diff-del-ink');
    expect(src).toContain('border-l-diff-add-ink');
    expect(src).not.toContain('segmentsToHtml(');
    expect(src).not.toContain('bg-info-30');
    expect(src).not.toContain('bg-success-30');
    expect(src).not.toContain('bg-info-10');
    expect(src).not.toContain('bg-success-10');
    expect(src).not.toContain('bg-info-5');
    expect(src).not.toContain('bg-success-5');
    // Word diff rides the shared setting, not a second toggle of its own.
    expect(src).toContain('useUi((s) => s.wordDiff)');
    // Accept / Remove stays a control, not a code wash.
    expect(src).toContain('border-info bg-info-20 text-info');
    expect(src).toContain('border-success bg-success-20 text-success');
  });

  it('only enables Mark resolved when every conflict is picked and markers are gone', () => {
    // Progress can show before save is legal — paint ≠ capability.
    expect(src).toContain('disabled={!canSave || saving}');
    expect(src).toContain('Mark resolved');
    expect(src).toContain('resolvedCount === total && !blockEditsHaveMarkers');
    expect(src).toContain('? !manualHasMarkers');
  });

  it('offers the whole-side pick as a labelled button with its keycap', () => {
    expect(src).toContain("`${full ? 'Remove' : 'Accept'} ${name} for this conflict`");
    expect(src).toContain('<Kbd className="h-3.5 min-w-3.5 rounded-[3px] px-1 text-[9px]">');
    expect(src).toContain('Accept all current changes in this file');
    // The old control was a checkbox hidden in the middle line's gutter.
    expect(src).not.toContain('Take all lines from A for this conflict');
  });

  it('names the sides the way VS Code does, with no invented A / B', () => {
    expect(src).toContain('aria-label="Accept All Current"');
    expect(src).toContain('aria-label="Accept All Incoming"');
    expect(src).toContain('Manual Resolution');
    // A word boundary keeps the legit "changed outside Bayon" copy out of the match.
    expect(src).not.toMatch(/\bside [AB]\b/);
    expect(src).not.toContain('Use {letter}');
  });

  it('shows which side was taken first, so the pick order is readable', () => {
    expect(src).toContain('const pickOrder = (index: number)');
    expect(src).toContain("sides.map((s) => sideLabel(block, s, headBranch)).join(' + ')");
    expect(src).toContain('{pickOrder(row.block)}');
    // Ordering itself lives in core now; the old sort pinned current ahead of incoming.
    expect(src).not.toContain("x.side === 'current' ? -1 : 1");
  });

  it('lifts each conflict off the context and marks the one you are on', () => {
    // Context stays on the flat page; conflict blocks get their own surface and a gap.
    expect(src).toContain(
      "active ? 'border-t-primary bg-list-selected' : 'border-t-border bg-surface-raised'",
    );
    expect(src).toContain("active ? 'bg-accent-4' : 'bg-surface'");
    // The result pane echoes the same block, so both halves agree on "you are here".
    expect(src).toContain('const activeOutputRow = (row: OutputRow)');
  });

  it('maps the conflicts onto a rail you can click to jump', () => {
    expect(src).toContain('aria-label="Conflict map"');
    expect(src).toContain('`Go to conflict ${i + 1}, ${state}`');
    // Ticks sit at the block's share of the file, not at even spacing.
    expect(src).toContain('(paneModel.blockStart.get(blockIndex) ?? 0) / rowCount');
  });

  it('takes the left and right panes with the left and right arrows', () => {
    expect(src).toContain("e.key === 'ArrowLeft' ? 'current' : 'incoming'");
    expect(src).not.toContain('/^[abAB]$/');
  });

  it('memoizes the derived row models', () => {
    expect(src).toContain('const paneModel = useMemo(() => buildPaneRows(blocks), [blocks])');
    expect(src).toContain('const outputStarts = useMemo(');
    expect(src).toContain('const outputModel = useMemo(');
  });
});

describe('resolved conflicts in Working Copy', () => {
  // Once a conflict is resolved git stages the result, which is indistinguishable from a file
  // it merged cleanly. MERGE_MSG's `# Conflicts:` block is the only thing that still knows.
  const MSG = "Merge branch 'other' into main\n\n# Conflicts:\n#\ta.txt\n#\tsrc/b.ts\n";

  it('splits MERGE_MSG into the commit draft and the conflicted paths', () => {
    expect(mergeCommitMessage(MSG)).toBe("Merge branch 'other' into main");
    expect(mergeConflictPaths(MSG)).toEqual(['a.txt', 'src/b.ts']);
  });

  it('reads no paths from a clean merge message, and survives a missing block', () => {
    expect(mergeConflictPaths("Merge branch 'other'\n")).toEqual([]);
    expect(mergeConflictPaths('')).toEqual([]);
    // Stops at the first non-path line rather than swallowing later comments.
    expect(mergeConflictPaths('m\n\n# Conflicts:\n#\ta.txt\n# note\n#\tb.txt\n')).toEqual([
      'a.txt',
    ]);
  });

  it('keeps the demo merge message listing the resolved file, so the badge has a source', () => {
    const paths = mergeConflictPaths(demoMergeMessage() ?? '');
    expect(paths).toContain('src/features/graph/lanePalette.ts');
    expect(paths).not.toEqual(demoConflicts());
  });

  it('badges the rows that left the conflict list but stayed in MERGE_MSG', () => {
    const src = read('apps/desktop/src/features/commit/WorkingCopyPanel.tsx');
    expect(src).toContain('mergedPaths.filter((p) => !conflictedPaths.has(p))');
    expect(src).toContain('resolved={resolvedPaths.has(file.path)}');
    expect(src).toContain('aria-label="Resolved conflict"');
  });

  it('leaves the comment stripping to the frontend so the block survives the boundary', () => {
    const rs = read('apps/desktop/src-tauri/src/core/commit.rs');
    expect(rs).not.toContain(".filter(|line| !line.starts_with('#'))");
    const src = read('apps/desktop/src/features/commit/WorkingCopyPanel.tsx');
    expect(src).toContain('mergeCommitMessage(mergeMsg)');
  });

  it('refreshes status after an external index write and leaves the resolver open', () => {
    const page = read('apps/desktop/src/features/repository/RepositoryPage.tsx');
    const start = page.indexOf('const handleChange = async () => {');
    const handleChange = page.slice(start, page.indexOf('void ipc.watchRepo(repoPath)', start));
    expect(handleChange).toContain('await useRepo.getState().refreshStatus()');
    expect(handleChange).not.toContain('openConflict');

    const resolver = read('apps/desktop/src/features/conflicts/ConflictResolver.tsx');
    const loadStart = resolver.indexOf('.conflictRead(path, file)');
    const loadEnd = resolver.indexOf(
      '}, [path, file, openConflict, conflicts, statusVersion, reloadVersion]);',
      loadStart,
    );
    const load = resolver.slice(loadStart, loadEnd);
    expect(load).toContain('externalConflictState(');
    expect(load).toContain('draftRef.current && !forceReload');
    expect(load).toContain("update === 'resolved' || update === 'changed'");
    expect(resolver).toContain('manualText ?? buildResult(), expectedContent');
    expect(resolver).toContain("window.addEventListener('focus', refresh)");
    expect(resolver).toContain('Reload file');
    expect(resolver).toContain('Resolve and stage externally');
  });
});

describe('in-progress operation banner', () => {
  const src = read('apps/desktop/src/features/commit/WorkingCopyOpBanner.tsx');

  it('leads with the built-in conflict view rather than an external editor', () => {
    expect(src).toContain('onClick={() => openConflict(conflicts[0])}');
    expect(src).toContain('Resolve conflicts');
    // The banner's first button is the primary one; bulk side-taking stays secondary.
    expect(src.indexOf('Resolve conflicts')).toBeLessThan(src.indexOf('Use ours'));
    expect(src).toContain('variant="primary"');
  });

  it('drops the external editor escape hatch, which the file menu still offers', () => {
    expect(src).not.toContain('openInEditorAction');
    expect(src).not.toContain('externalEditorLabel');
    expect(src).not.toContain('open them in your editor');
    expect(read('apps/desktop/src/features/file-actions/FileActionsMenu.tsx')).toContain(
      'openInEditorAction',
    );
  });
});

describe('Kbd', () => {
  // Global design-system component, pinned here because the conflict view is where its
  // flatness showed up: the keycaps next to Accept Current / Accept Incoming.
  it('stands up off the surface instead of wearing a flat drop shadow', () => {
    const src = read('packages/design-system/src/components/misc.tsx');
    expect(src).toContain(
      'shadow-[inset_0_1px_0_hsl(var(--surface-overlay)),0_2px_0_hsl(var(--border))]',
    );
    expect(src).toContain('rounded-kbd');
    expect(src).not.toContain('text-foreground shadow-sm');
  });
});
