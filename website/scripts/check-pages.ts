import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = 'website/doc_build';
const base = '/bayon/';
const origin = 'https://noyobo.github.io';
const publicPages = new Set([
  'index.html',
  'download.html',
  'zh/index.html',
  'zh/download.html',
  '404.html',
]);
for (const file of new Bun.Glob('**/*.{md,mdx,html,txt}').scanSync(root)) {
  if (
    file.endsWith('.html') ? !publicPages.has(file) : /\.mdx?$|(^|\/)llms[^/]*\.txt$/.test(file)
  ) {
    throw new Error(`Unexpected page or documentation export: ${file}`);
  }
}
for (const page of new Bun.Glob('**/*.html').scanSync(root)) {
  const source = readFileSync(join(root, page), 'utf8');
  for (const [, value] of source.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = new URL(value, origin + base + page);
    if (url.origin !== origin) continue;
    const file = decodeURIComponent(url.pathname.slice(base.length));
    const target = join(root, file, file.endsWith('/') || !file ? 'index.html' : '');
    if (!url.pathname.startsWith(base) || !existsSync(target)) {
      throw new Error(`Broken Pages link in ${page}: ${value}`);
    }
  }
}
