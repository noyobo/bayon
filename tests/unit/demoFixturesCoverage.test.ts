import { afterEach, describe, expect, it } from 'bun:test';
import { inflateSync } from 'node:zlib';
import {
  DEMO_ADDED_IMAGE_PATH,
  DEMO_ARCHITECTURE_PATH,
  DEMO_BINARY_PATH,
  DEMO_CMAKE_LISTS_PATH,
  DEMO_CMAKE_PATH,
  DEMO_COMMIT_LAB_PATH,
  DEMO_DISCARD_LAB_PATH,
  DEMO_DOCKERFILE_PATH,
  DEMO_EDITORCONFIG_PATH,
  DEMO_GITIGNORE_PATH,
  DEMO_IMAGE_PATH,
  DEMO_INI_PATH,
  DEMO_LESS_PATH,
  DEMO_LIGHT_DIRTY_PATH,
  DEMO_MAKEFILE_PATH,
  DEMO_PROPERTIES_PATH,
  DEMO_REBASE_LAB_PATH,
  DEMO_RENAME_OLD_PATH,
  DEMO_RENAME_PATH,
  DEMO_SCSS_PATH,
  DEMO_SHORT_PATH,
  DEMO_STAGED_RENAME_OLD_PATH,
  DEMO_STAGED_RENAME_PATH,
  DEMO_SUBMODULE_PATH,
  DEMO_SYNTAX_REPO_PATH,
  DEMO_TYPECHANGE_PATH,
  DEMO_UNSTAGED_DELETE_PATH,
  DEMO_VUE_PATH,
  demoBranches,
  demoClearOperation,
  demoCommitDiff,
  demoCommitInfo,
  demoCompleteOperation,
  demoConflicts,
  demoCreateBranch,
  demoDeleteBranch,
  demoDiscardFile,
  demoDiscardFiles,
  demoFileDiff,
  demoFileDiffFor,
  demoFileText,
  demoHistory,
  demoMerge,
  demoMergeMessage,
  demoRebaseContinue,
  demoRepo,
  demoRepoAt,
  demoSideLaneMultiDiffOid,
  demoStageAll,
  demoStageFile,
  demoStashCreate,
  demoStashDrop,
  demoStashes,
  demoStashFiles,
  demoStatus,
  demoStatusAt,
  demoTagCreate,
  demoTagDelete,
  demoTags,
  demoTagsAt,
  demoUnpushedTags,
  demoUnstageFile,
  demoWorld,
  resetDemoPartialHunks,
  resetDemoStatus,
  resolveDemoConflict,
  seedDemoConflicts,
} from '../../apps/desktop/src/core/demo';
import { isDiffFullyExpanded } from '../../apps/desktop/src/features/diff/model/flatDiff';
import {
  expandWholeTextDiff,
  splitFileLines,
} from '../../apps/desktop/src/features/diff/model/textDiffExpansion';

const BAYON = '/Users/demo/projects/bayon';
const TEMPLE = '/Users/demo/projects/temple-ui';

afterEach(() => {
  resetDemoStatus();
  resetDemoPartialHunks();
});

describe('demo fixture coverage', () => {
  it('leaves a matching neighbor and reports a blocked path in the discard demo', () => {
    const repo = DEMO_DISCARD_LAB_PATH;
    expect(
      demoDiscardFiles(repo, [
        { file: 'docs/[ab].md', staged: true },
        { file: 'docs/renamed.md', staged: true },
        { file: 'docs/blocked.md', staged: true },
      ]),
    ).toEqual(['docs/blocked.md']);
    expect(demoStatusAt(repo).files.map((row) => row.path)).toEqual([
      'docs/a.md',
      'docs/blocked.md',
    ]);
  });

  it('keeps retrying the blocked rebase commit until the untracked file is gone', () => {
    const repo = DEMO_REBASE_LAB_PATH;
    const halfway = demoRepoAt(repo);
    expect(halfway.state).toBe('rebase');
    expect(() => demoRebaseContinue(repo)).toThrow(/Add release notes.*docs\/later\.md/);
    expect(demoRepoAt(repo)).toEqual(halfway);
    expect(demoDiscardFile(repo, 'docs/later.md')).toBe(true);
    expect(demoRebaseContinue(repo).status).toBe('ok');
    const finished = demoRepoAt(repo);
    expect(finished.state).toBe('clean');
    const commits = demoHistory({ limit: 10, skip: 0, refs: [] }, repo).commits;
    expect(commits[0].oid).toBe(finished.headOid!);
    expect(commits.map((commit) => commit.summary)).toEqual([
      'Remove release notes',
      'Add release notes',
      'Update the handbook',
      'Initial documentation',
    ]);
    expect(commits[0].parents).toEqual([commits[1].oid]);
    expect(commits[1].parents).toEqual([halfway.headOid!]);
  });

  it('seeds merge conflicts on angkorgit Working Copy + repo.state', () => {
    expect(demoRepo.state).toBe('merge');
    expect(demoConflicts(BAYON).length).toBe(2);
    expect(demoStatusAt(BAYON).files.some((f) => f.unstaged === 'conflicted')).toBe(true);
    expect(demoConflicts(TEMPLE)).toEqual([]);
    expect(demoStatusAt(TEMPLE).files.every((f) => f.unstaged !== 'conflicted')).toBe(true);
    expect(demoRepoAt(TEMPLE).state).toBe('clean');
  });

  it('seeds one conflict of that merge already resolved: staged, off the conflict list', () => {
    const resolved = 'src/features/graph/lanePalette.ts';
    expect(demoConflicts(BAYON)).not.toContain(resolved);
    const row = demoStatusAt(BAYON).files.find((f) => f.path === resolved);
    expect(row).toEqual({ path: resolved, origPath: null, staged: 'modified', unstaged: null });
    // Staged side carries the merged body; nothing left unstaged.
    expect(demoFileDiffFor(resolved, true).hunks).not.toHaveLength(0);
    expect(demoFileDiffFor(resolved, false).hunks).toHaveLength(0);
    // Git keeps every file that conflicted in the merge message, resolved ones included.
    expect(demoMergeMessage()).toContain(resolved);
  });

  it('projects each working-copy change onto the side the status row owns', () => {
    for (const repo of [demoRepo.path, DEMO_SYNTAX_REPO_PATH, DEMO_LIGHT_DIRTY_PATH]) {
      const world = demoWorld(repo);
      for (const row of world.files) {
        const staged = demoFileDiffFor(row.path, true, undefined, world);
        const unstaged = demoFileDiffFor(row.path, false, undefined, world);
        if (row.staged == null) {
          expect(staged.hunks).toEqual([]);
          expect(staged.isImage).toBe(false);
          expect(staged.isBinary).toBe(false);
          expect(demoFileText(row.path, true, world)).toBeNull();
        }
        if (row.unstaged == null) {
          expect(unstaged.hunks).toEqual([]);
          expect(unstaged.isImage).toBe(false);
          expect(unstaged.isBinary).toBe(false);
          expect(demoFileText(row.path, false, world)).toBeNull();
        }
        if (row.staged != null && row.unstaged != null) {
          const stagedHeaders = new Set(staged.hunks.map((hunk) => hunk.header));
          for (const hunk of unstaged.hunks) expect(stagedHeaders.has(hunk.header)).toBe(false);
        }
      }
    }

    const path = 'src/features/graph/CommitGraph.tsx';
    const staged = demoFileDiffFor(path, true);
    const unstaged = demoFileDiffFor(path, false);
    expect(staged.hunks).toHaveLength(1);
    expect(staged.hunks[0]?.header).toBe(demoFileDiff.hunks[0]?.header);
    expect(unstaged.hunks.length).toBe(demoFileDiff.hunks.length - 1);
    const text = demoFileText(path, true);
    const lines = splitFileLines(text ?? '');
    const whole = expandWholeTextDiff(demoFileDiff, lines);
    expect(whole.hunks).toHaveLength(1);
    expect(isDiffFullyExpanded(whole, lines.length)).toBe(true);
  });

  it('covers status kind matrix and binary/image diffs', () => {
    const kinds = new Set(demoStatus.files.flatMap((f) => [f.staged, f.unstaged]).filter(Boolean));
    expect(kinds.has('conflicted')).toBe(true);
    expect(kinds.has('typechange')).toBe(true);
    expect(kinds.has('new')).toBe(true);
    expect(kinds.has('renamed')).toBe(true);
    expect(kinds.has('deleted')).toBe(true);
    expect(demoStatus.files.some((f) => f.isSubmodule)).toBe(true);
    expect(demoStatus.files.some((f) => f.unstaged === 'deleted')).toBe(true);
    expect(demoStatus.files.some((f) => f.staged === 'renamed')).toBe(true);
    expect(demoFileDiffFor(DEMO_IMAGE_PATH).isImage).toBe(true);
    expect(demoFileDiffFor(DEMO_IMAGE_PATH).oldImage).not.toBe(
      demoFileDiffFor(DEMO_IMAGE_PATH).newImage,
    );
    const added = demoFileDiffFor(DEMO_ADDED_IMAGE_PATH, true);
    expect(added.status).toBe('new');
    expect(added.oldImage).toBeNull();
    expect(added.newImage).toBeTruthy();
    const image = demoFileDiffFor(DEMO_IMAGE_PATH);
    const oldPng = pngHeader(image.oldImage!);
    const newPng = pngHeader(image.newImage!);
    expect(oldPng).toEqual({ width: 96, height: 40, colorType: 6 });
    expect(newPng).toEqual({ width: 64, height: 48, colorType: 2 });
    expect(image.oldBytes).not.toBe(image.newBytes);
    expect(transparentPixels(image.oldImage!)).toBeGreaterThan(0);
    expect(demoFileDiffFor(DEMO_BINARY_PATH).isBinary).toBe(true);
    expect(
      demoStatus.files.some((f) => f.path === DEMO_SHORT_PATH && f.unstaged === 'untracked'),
    ).toBe(true);
    const short = demoFileDiffFor(DEMO_SHORT_PATH, false);
    expect(short.status).toBe('new');
    expect(short.hunks[0]?.newLines).toBeLessThan(10);
    expect(demoFileDiffFor(DEMO_SHORT_PATH, true).hunks).toEqual([]);
  });

  it('serves dedicated diffs for rename, typechange, delete, and submodule', () => {
    const renamed = demoFileDiffFor(DEMO_RENAME_PATH);
    expect(renamed).toMatchObject({
      status: 'renamed',
      oldPath: DEMO_RENAME_OLD_PATH,
    });
    expect(renamed.hunks.length).toBeGreaterThan(0);

    const stagedRename = demoFileDiffFor(DEMO_STAGED_RENAME_PATH, true);
    expect(stagedRename).toMatchObject({
      status: 'renamed',
      oldPath: DEMO_STAGED_RENAME_OLD_PATH,
    });

    const deleted = demoFileDiffFor(DEMO_UNSTAGED_DELETE_PATH);
    expect(deleted.status).toBe('deleted');
    expect(deleted.deletions).toBeGreaterThan(0);

    const typechange = demoFileDiffFor(DEMO_TYPECHANGE_PATH);
    expect(typechange.status).toBe('modified');
    expect(typechange.hunks[0]?.lines.some((l) => l.content.includes('symlink'))).toBe(true);

    const submodule = demoFileDiffFor(DEMO_SUBMODULE_PATH);
    expect(submodule.hunks[0]?.lines.some((l) => l.content.includes('Subproject commit'))).toBe(
      true,
    );

    const architecture = demoFileDiffFor(DEMO_ARCHITECTURE_PATH);
    expect(architecture.status).toBe('new');
    expect(architecture.hunks[0]?.lines.some((l) => l.content.includes('IDE companion'))).toBe(
      true,
    );
  });

  it('keeps syntax highlight samples in syntax-lab only', () => {
    expect(demoStatus.files.some((f) => f.path === DEMO_LESS_PATH)).toBe(false);
    const files = demoStatusAt(DEMO_SYNTAX_REPO_PATH).files;
    expect(files.map((f) => f.path)).toEqual([
      'scripts/report',
      'scripts/greet',
      'miniapp/pages/home.wxml',
      'miniapp/pages/home.tyml',
      'miniapp/pages/home.wxss',
      'miniapp/pages/home.tyss',
      'miniapp/pages/format.wxs',
      'miniapp/pages/format.sjs',
      'miniapp/pages/home.custom',
      DEMO_LESS_PATH,
      DEMO_VUE_PATH,
      DEMO_SCSS_PATH,
      DEMO_DOCKERFILE_PATH,
      DEMO_MAKEFILE_PATH,
      DEMO_CMAKE_LISTS_PATH,
      DEMO_CMAKE_PATH,
      DEMO_GITIGNORE_PATH,
      DEMO_EDITORCONFIG_PATH,
      DEMO_INI_PATH,
      DEMO_PROPERTIES_PATH,
    ]);
    expect(demoStatusAt(DEMO_SYNTAX_REPO_PATH)).toMatchObject({ ahead: 0, behind: 0 });
    expect(demoRepoAt(DEMO_SYNTAX_REPO_PATH)).toMatchObject({
      name: 'syntax-lab',
      headBranch: 'main',
    });

    const vue = demoFileDiffFor(DEMO_VUE_PATH);
    const vueLines = vue.hunks.flatMap((hunk) => hunk.lines.map((line) => line.content));
    expect(vueLines.some((line) => /^\s*<\/?(template|script|style)\b/.test(line))).toBe(false);
    expect(vueLines.some((line) => line.includes('{{ n + 1 }}'))).toBe(true);
    expect(vueLines.some((line) => line.includes('ref<number>'))).toBe(true);
    expect(vueLines.some((line) => line.includes('$accent'))).toBe(true);
    expect(vueLines.some((line) => line.includes('"</script>"'))).toBe(true);
    const vueText = demoFileText(DEMO_VUE_PATH) ?? '';
    expect(vueText).toContain('<template>');
    expect(vueText).toContain('<script lang="ts">');
    expect(vueText).toContain('<style lang="scss">');
    const syntax = demoWorld(DEMO_SYNTAX_REPO_PATH);
    expect(demoFileDiffFor(DEMO_VUE_PATH, true, undefined, syntax).hunks).toEqual([]);
    const less = demoFileDiffFor(DEMO_LESS_PATH, false, undefined, syntax);
    expect(less.hunks[0]?.lines.some((l) => l.content.includes('@accent'))).toBe(true);
    expect(demoFileDiffFor(DEMO_LESS_PATH, true, undefined, syntax).hunks).toEqual([]);
    expect(
      demoFileDiffFor(DEMO_SCSS_PATH).hunks[0]?.lines.some((l) => l.content.includes('$radius')),
    ).toBe(true);
    expect(demoFileDiffFor(DEMO_DOCKERFILE_PATH).status).toBe('new');
    expect(
      demoFileDiffFor(DEMO_MAKEFILE_PATH).hunks[0]?.lines.some((l) => l.content.includes('.PHONY')),
    ).toBe(true);
    expect(
      demoFileDiffFor(DEMO_CMAKE_LISTS_PATH).hunks[0]?.lines.some((l) =>
        l.content.includes('project('),
      ),
    ).toBe(true);
    expect(
      demoFileDiffFor(DEMO_CMAKE_PATH).hunks[0]?.lines.some((l) => l.content.includes('WARNINGS')),
    ).toBe(true);
    expect(
      demoFileDiffFor(DEMO_GITIGNORE_PATH).hunks[0]?.lines.some((l) => l.content === '.env.local'),
    ).toBe(true);
    expect(
      demoFileDiffFor(DEMO_EDITORCONFIG_PATH).hunks[0]?.lines.some((l) =>
        l.content.includes('indent_size'),
      ),
    ).toBe(true);
    expect(
      demoFileDiffFor(DEMO_INI_PATH).hunks[0]?.lines.some((l) => l.content.includes('theme')),
    ).toBe(true);
    expect(
      demoFileDiffFor(DEMO_PROPERTIES_PATH).hunks[0]?.lines.some((l) =>
        l.content.includes('tagline'),
      ),
    ).toBe(true);
  });

  it('keeps commit specimens on commit-lab, off the shared history', () => {
    const page = demoHistory({ skip: 0, limit: 20, refs: [] }, DEMO_COMMIT_LAB_PATH);
    expect(page.commits[0]?.summary).toBe('fix: typo');
    expect(page.total).toBe(12);
    const by = new Map(page.commits.map((c) => [c.summary, c]));
    expect(by.get('fix: typo')?.body).toBe('');
    expect(by.get('fix: rename helper')?.body.split('\n')).toHaveLength(1);
    expect((by.get('docs: explain the release process')?.body.split('\n').length ?? 0) >= 8).toBe(
      true,
    );
    const long = page.commits.find((c) => c.summary.startsWith('feat: rename the public helper'));
    expect(long?.summary.length).toBeGreaterThan(80);
    expect(long?.body).toBe('');
    expect(by.get('chore: follow the rename')?.body).toBe('');

    const tags = demoTagsAt(DEMO_COMMIT_LAB_PATH);
    expect(tags.filter((t) => t.targetOid === by.get('release: 1.0.0')?.oid)).toHaveLength(1);
    expect(tags.filter((t) => t.targetOid === by.get('release: 1.1.0')?.oid)).toHaveLength(3);
    expect(demoTags).toHaveLength(3);
    expect(demoTags.every((t) => !t.targetOid.startsWith('c1ab'))).toBe(true);

    expect(demoCommitDiff(by.get('feat: split theme tokens across files')?.oid)).toHaveLength(3);
    expect(demoCommitDiff(by.get('feat: expand the fixture table')?.oid)[0]?.additions).toBe(80);
    expect(demoCommitDiff(by.get('chore: follow the rename')?.oid)[0]?.additions).toBe(1);
    expect(demoCommitDiff(by.get('fix: typo')?.oid)).toHaveLength(1);
    expect(demoStatusAt(DEMO_COMMIT_LAB_PATH).files).toEqual([]);
  });

  it('mutates Working Copy on stage / unstage / discard', () => {
    const path = 'lynx-miniapp/pages/home/index.js';
    demoStageFile(BAYON, path);
    expect(demoStatus.files.find((f) => f.path === path)).toMatchObject({
      staged: 'modified',
      unstaged: null,
    });
    demoUnstageFile(BAYON, path);
    expect(demoStatus.files.find((f) => f.path === path)).toMatchObject({
      staged: null,
      unstaged: 'modified',
    });
    expect(demoDiscardFile(BAYON, path)).toBe(true);
    expect(demoStatus.files.find((f) => f.path === path)).toBeUndefined();
  });

  it('stages a hunk in every demo repo, not just the one the writers used to hardcode', () => {
    // syntax-lab used to rebuild its rows from a const seed per status() call, so
    // stage landed on bayon's list and the change-bar check never moved.
    const before = demoStatusAt(DEMO_SYNTAX_REPO_PATH).files.find((f) => f.path === DEMO_LESS_PATH);
    expect(before).toMatchObject({ staged: null, unstaged: 'modified' });

    demoStageFile(DEMO_SYNTAX_REPO_PATH, DEMO_LESS_PATH);

    expect(
      demoStatusAt(DEMO_SYNTAX_REPO_PATH).files.find((f) => f.path === DEMO_LESS_PATH),
    ).toMatchObject({ staged: 'modified', unstaged: null });
    // The bayon world must not have grown a row for another repo's file.
    expect(demoStatus.files.some((f) => f.path === DEMO_LESS_PATH)).toBe(false);
  });

  it('stageAll skips conflicted rows', () => {
    demoStageAll(BAYON);
    expect(demoStatus.files.filter((f) => f.unstaged === 'conflicted')).toHaveLength(2);
    expect(demoStatus.files.every((f) => f.unstaged === 'conflicted' || f.unstaged == null)).toBe(
      true,
    );
  });

  it('resolves commitInfo by oid and returns multi-file commit diffs', () => {
    const tip = demoHistory({ skip: 0, limit: 1, refs: [] }).commits[0];
    const other = demoHistory({ skip: 3, limit: 1, refs: [] }).commits[0];
    expect(demoCommitInfo(other.oid.slice(0, 8)).oid).toBe(other.oid);
    expect(demoCommitInfo(tip.oid).oid).toBe(tip.oid);
    expect(demoCommitDiff().length).toBeGreaterThanOrEqual(4);
    expect(demoCommitDiff().some((d) => d.isImage)).toBe(true);
    expect(demoCommitDiff().some((d) => d.isBinary)).toBe(true);
    // Side-lane oids get a richer MultiDiff stack.
    const stacked = demoCommitDiff(demoSideLaneMultiDiffOid());
    expect(stacked.length).toBeGreaterThanOrEqual(5);
    expect(stacked.some((d) => d.path.includes('MultiDiffPanel'))).toBe(true);
  });

  it('merge feature/lanes reseeds conflicts; Abort clears them', () => {
    demoClearOperation();
    expect(demoRepo.state).toBe('clean');
    expect(demoMerge('feature/lanes').status).toBe('conflicts');
    expect(demoRepo.state).toBe('merge');
    expect(demoMerge('develop').status).toBe('ok');
    demoClearOperation();
    expect(demoConflicts()).toEqual([]);
  });

  it('keeps merge in progress after resolving all conflicts until Abort or complete', () => {
    seedDemoConflicts();
    expect(demoRepo.state).toBe('merge');
    expect(demoConflicts()).toHaveLength(2);
    expect(demoMergeMessage()).toContain('feature/lane-colors');

    for (const file of [...demoConflicts()]) {
      resolveDemoConflict(file, 'resolved body\n');
    }
    expect(demoConflicts()).toEqual([]);
    expect(demoRepo.state).toBe('merge');
    expect(demoStatus.files.filter((f) => f.staged === 'modified').length).toBeGreaterThanOrEqual(
      2,
    );

    demoCompleteOperation();
    expect(demoRepo.state).toBe('clean');
    expect(demoMergeMessage()).toBeNull();

    seedDemoConflicts();
    resolveDemoConflict(demoConflicts()[0]!);
    demoClearOperation();
    expect(demoRepo.state).toBe('clean');
    expect(demoConflicts()).toEqual([]);
  });

  it('mutates tags, stashes, and unpushed tag fixture', () => {
    expect(demoUnpushedTags(BAYON)).toEqual(['release-candidate-for-the-big-migration']);
    expect(demoStashFiles(1).length).toBe(2);

    const before = demoTags.length;
    demoTagCreate('v-demo', null, 'demo tag');
    expect(demoTags).toHaveLength(before + 1);
    demoTagDelete('v-demo');
    expect(demoTags).toHaveLength(before);

    const stashCount = demoStashes.length;
    demoStashCreate('temp stash');
    expect(demoStashes).toHaveLength(stashCount + 1);
    demoStashDrop(0);
    expect(demoStashes).toHaveLength(stashCount);
  });

  it('creates local branches from createBranch', () => {
    demoCreateBranch(BAYON, 'feature/demo-fixture', null, false);
    expect(demoBranches.some((b) => b.name === 'feature/demo-fixture')).toBe(true);
    demoDeleteBranch('feature/demo-fixture', false, true);
  });
});

function pngHeader(b64: string) {
  const bytes = Buffer.from(b64, 'base64');
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    colorType: bytes[25],
  };
}

/** Count fully transparent pixels. Filter 0/1/2 only — the demo PNG uses filter 0. */
function transparentPixels(b64: string): number {
  const bytes = Buffer.from(b64, 'base64');
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const parts: Buffer[] = [];
  let pos = 8;
  while (pos + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(pos);
    const type = bytes.toString('ascii', pos + 4, pos + 8);
    if (type === 'IDAT') parts.push(bytes.subarray(pos + 8, pos + 8 + length));
    if (type === 'IEND') break;
    pos += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * 4;
  const row = Buffer.alloc(stride);
  const prev = Buffer.alloc(stride);
  let transparent = 0;
  let offset = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[offset];
    offset += 1;
    raw.copy(row, 0, offset, offset + stride);
    offset += stride;
    if (filter === 1) {
      for (let x = 0; x < stride; x++) row[x] = (row[x]! + (x >= 4 ? row[x - 4]! : 0)) & 255;
    } else if (filter === 2) {
      for (let x = 0; x < stride; x++) row[x] = (row[x]! + prev[x]!) & 255;
    } else if (filter !== 0) {
      throw new Error(`unsupported png filter ${filter}`);
    }
    for (let x = 3; x < stride; x += 4) if (row[x] === 0) transparent += 1;
    row.copy(prev);
  }
  return transparent;
}
