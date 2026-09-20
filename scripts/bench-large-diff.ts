/**
 * One-shot large-diff timings. Not part of the test suite.
 * Run: bun scripts/bench-large-diff.ts
 */
import { performance } from 'node:perf_hooks';
import type { FileDiff } from '@bayon/core';
import { webkit } from 'playwright';
import { flattenInlineDiff } from '../apps/desktop/src/features/diff/VirtualDiff';
import {
  displayLineContent,
  highlightLineState,
  windowedLineContent,
} from '../apps/desktop/src/shared/highlight';

function diffOf(path: string, lines: string[]): FileDiff {
  return {
    path,
    oldPath: null,
    status: 'modified',
    hunks: [
      {
        header: '@@',
        oldStart: 1,
        oldLines: lines.length,
        newStart: 1,
        newLines: lines.length,
        lines: lines.map((content, i) => ({
          kind: 'addition' as const,
          oldLineNo: null,
          newLineNo: i + 1,
          content,
        })),
      },
    ],
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions: lines.length,
    deletions: 0,
  };
}

function repeat(ch: string, n: number): string {
  return ch.repeat(n);
}

function median(samples: number[]): number {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function time(fn: () => void, runs = 5): number {
  fn();
  const samples: number[] = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    fn();
    samples.push(performance.now() - t0);
  }
  return median(samples);
}

const cases = [
  {
    name: 'typical (400 × 80)',
    lines: Array.from({ length: 400 }, (_, i) => `const value${i} = ${i}; // ${'x'.repeat(40)}`),
  },
  {
    name: 'long file (8k × 80)',
    lines: Array.from({ length: 8000 }, (_, i) => `export const n${i} = ${i};`),
  },
  {
    name: 'minified line (1 × 300k)',
    lines: [repeat('a', 300_000)],
  },
  {
    name: 'byte gate (~4.4MB, 22k × 200)',
    lines: Array.from({ length: 22_000 }, () => repeat('x', 200)),
  },
  {
    name: '20 lines at cap (20 × 5k)',
    lines: Array.from({ length: 20 }, () => repeat('y', 5000)),
  },
];

console.log('## JS (bun, no DOM)\n');
console.log('| case | chars | flatten ms | highlight visible ms |');
console.log('| --- | ---: | ---: | ---: |');

for (const c of cases) {
  const diff = diffOf('bench.js', c.lines);
  const chars = c.lines.reduce((n, line) => n + line.length, 0);
  const flattenMs = time(() => {
    flattenInlineDiff(diff);
  });
  const rows = flattenInlineDiff(diff);
  const visible = rows.filter((row) => row.kind === 'line').slice(0, 40);
  const highlightMs = time(() => {
    for (const row of visible) {
      if (row.kind !== 'line') continue;
      const paint = windowedLineContent(row.line.content, 0, 960);
      highlightLineState(paint, 'javascript', false);
    }
  });
  console.log(
    `| ${c.name} | ${chars.toLocaleString()} | ${flattenMs.toFixed(2)} | ${highlightMs.toFixed(2)} |`,
  );
}

const pageSrc = `<!doctype html>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; }
  #host { height: 720px; width: 1200px; overflow: auto; font: 13px/20px ui-monospace, monospace; }
  .layer { position: relative; }
  .row { position: absolute; left: 0; height: 20px; white-space: pre; }
</style>
<div id="host"></div>
<script>
  const host = document.getElementById('host');
  function now() { return performance.now(); }
  window.runCase = async ({ rows, layerWidth }) => {
    host.replaceChildren();
    const layer = document.createElement('div');
    layer.className = 'layer';
    layer.style.width = layerWidth + 'px';
    layer.style.height = (rows.length * 20) + 'px';
    const t0 = now();
    rows.forEach((text, i) => {
      const div = document.createElement('div');
      div.className = 'row';
      div.style.transform = 'translateY(' + (i * 20) + 'px)';
      div.textContent = text;
      layer.appendChild(div);
    });
    host.appendChild(layer);
    const build = now() - t0;
    const t1 = now();
    void layer.offsetWidth;
    void host.scrollWidth;
    const layout = now() - t1;
    const steps = [];
    host.scrollLeft = 0;
    const step = Math.max(80, Math.floor(layerWidth / 40));
    for (let i = 0; i < 24; i++) {
      const a = now();
      host.scrollLeft = Math.min(layer.scrollWidth, (i + 1) * step);
      void host.scrollLeft;
      void layer.offsetWidth;
      steps.push(now() - a);
      await new Promise((r) => requestAnimationFrame(r));
    }
    steps.sort((a, b) => a - b);
    return {
      nodes: rows.length,
      chars: rows.reduce((n, s) => n + s.length, 0),
      scrollWidth: host.scrollWidth,
      build,
      layout,
      scrollMed: steps[Math.floor(steps.length / 2)],
      scrollMax: steps[steps.length - 1],
    };
  };
</script>`;

/** Walk every line the way the first paint's width scan does. Caps at 5_000 chars. */
function scanLines(diff: FileDiff): void {
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) {
      const text = displayLineContent(line.content);
      let extra = 0;
      for (let i = 0; i < text.length; i++) if (text[i] === '\t') extra += 3;
      void (text.length + extra);
    }
  }
}

/**
 * First frame after FileDiff is in hand: flatten + width scan + a tall frame
 * with only the viewport rows. Doubles until that sum crosses 200ms.
 */
async function sweepFirstFrame(): Promise<void> {
  const budget = 200;
  const counts = [10_000, 20_000, 40_000, 80_000, 160_000, 320_000, 640_000, 1_280_000];
  const widths = [80, 200];
  const browser = await webkit.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(pageSrc);
  await page.evaluate(() => {
    window.firstFrame = ({ height, rows, layerWidth }) => {
      const host = document.getElementById('host');
      if (!host) return { build: 0, layout: 0, scrollHeight: 0 };
      host.replaceChildren();
      const now = () => performance.now();
      const t0 = now();
      const layer = document.createElement('div');
      layer.className = 'layer';
      layer.style.width = `${layerWidth}px`;
      layer.style.height = `${height}px`;
      for (let i = 0; i < rows.length; i++) {
        const div = document.createElement('div');
        div.className = 'row';
        div.style.transform = `translateY(${i * 20}px)`;
        div.textContent = rows[i] ?? '';
        layer.appendChild(div);
      }
      host.appendChild(layer);
      const build = now() - t0;
      const t1 = now();
      void layer.offsetHeight;
      void host.scrollHeight;
      return { build, layout: now() - t1, scrollHeight: host.scrollHeight };
    };
  });

  console.log('\n## First-frame sweep (FileDiff in hand → frame + viewport rows)\n');
  console.log('| lines | width | chars | flatten ms | scan ms | dom ms | layout ms | first ms |');
  console.log('| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');

  let crossed: string | null = null;
  for (const width of widths) {
    const sample = repeat('x', width);
    const visible = windowedLineContent(sample, 0, 960);
    for (const n of counts) {
      const runs = n >= 160_000 ? 1 : 3;
      const lines = new Array<string>(n);
      for (let i = 0; i < n; i++) lines[i] = sample;
      const diff = diffOf('bench.txt', lines);
      let flattenMs = 0;
      let scanMs = 0;
      let rowCount = n + 1;
      try {
        flattenMs = time(() => {
          flattenInlineDiff(diff);
        }, runs);
        scanMs = time(() => {
          scanLines(diff);
        }, runs);
        rowCount = flattenInlineDiff(diff).length;
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        console.log(
          `| ${n.toLocaleString()} | ${width} | ${(n * width).toLocaleString()} | FAIL | | | | ${reason} |`,
        );
        crossed ??= `${n.toLocaleString()} lines × ${width} chars never paints: ${reason}`;
        break;
      }
      const paint = await page.evaluate((input) => window.firstFrame(input), {
        height: rowCount * 20,
        rows: Array.from({ length: 40 }, () => visible),
        layerWidth: 1200,
      });
      const first = flattenMs + scanMs + paint.build + paint.layout;
      const chars = n * width;
      console.log(
        `| ${n.toLocaleString()} | ${width} | ${chars.toLocaleString()} | ${flattenMs.toFixed(1)} | ${scanMs.toFixed(1)} | ${paint.build.toFixed(1)} | ${paint.layout.toFixed(1)} | ${first.toFixed(1)} |`,
      );
      if (first > budget && !crossed) {
        crossed = `${n.toLocaleString()} lines × ${width} chars, first frame ${first.toFixed(1)}ms`;
        break;
      }
    }
    if (crossed) break;
  }

  const longLine = repeat('a', 300_000);
  const long = diffOf('bench.txt', [longLine]);
  const longFlatten = time(() => {
    flattenInlineDiff(long);
  });
  const longScan = time(() => {
    scanLines(long);
  });
  const longPaint = await page.evaluate((input) => window.firstFrame(input), {
    height: 40,
    rows: [windowedLineContent(longLine, 0, 960)],
    layerWidth: Math.ceil(5000 * 7.3),
  });
  const longFirst = longFlatten + longScan + longPaint.build + longPaint.layout;
  console.log(
    `| 1 | 300000 | 300,000 | ${longFlatten.toFixed(1)} | ${longScan.toFixed(1)} | ${longPaint.build.toFixed(1)} | ${longPaint.layout.toFixed(1)} | ${longFirst.toFixed(1)} |`,
  );

  console.log(
    crossed
      ? `\nThreshold: ${crossed} (budget ${budget}ms).`
      : `\nNo case crossed ${budget}ms. Virtual first frame stays under the budget through 1,280,000 lines.`,
  );
  await browser.close();
}

if (process.argv.includes('--sweep')) {
  await sweepFirstFrame();
  process.exit(0);
}

const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await page.setContent(pageSrc);

function windowed(line: string): string {
  return windowedLineContent(line, 0, 960);
}

const CHAR_W = 7.3;
const paintCases: { name: string; rows: string[]; layerWidth: number }[] = [
  {
    name: 'windowed virtual (what Show Diff paints)',
    rows: Array.from({ length: 40 }, () => windowed(repeat('a', 300_000))),
    layerWidth: Math.ceil(5000 * CHAR_W),
  },
  {
    name: 'cap, no window (40 × 5k in a 36k px layer)',
    rows: Array.from({ length: 40 }, () => repeat('a', 5000)),
    layerWidth: Math.ceil(5000 * CHAR_W),
  },
  {
    name: 'naive minified (1 × 300k, ~2.2M px layer)',
    rows: [repeat('a', 300_000)],
    layerWidth: Math.ceil(300_000 * CHAR_W),
  },
  {
    name: 'no virtualizer (8k short rows)',
    rows: Array.from({ length: 8000 }, (_, i) => `export const n${i} = ${i};`),
    layerWidth: 1200,
  },
];

console.log('\n## WebKit paint (Playwright WebKit 26, 1200×800)\n');
console.log(
  '| case | nodes | DOM chars | layer px | build ms | layout ms | scroll med ms | scroll max ms |',
);
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');

for (const c of paintCases) {
  const result = await page.evaluate((input) => window.runCase(input), {
    rows: c.rows,
    layerWidth: c.layerWidth,
  });
  console.log(
    `| ${c.name} | ${result.nodes} | ${result.chars.toLocaleString()} | ${result.scrollWidth.toLocaleString()} | ${result.build.toFixed(1)} | ${result.layout.toFixed(1)} | ${result.scrollMed.toFixed(1)} | ${result.scrollMax.toFixed(1)} |`,
  );
}

await browser.close();
