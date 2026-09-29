import type { LanguageRegistration } from '@shikijs/core';
import astro from '@shikijs/langs/astro';
import bash from '@shikijs/langs/bash';
import cmake from '@shikijs/langs/cmake';
import cpp from '@shikijs/langs/cpp';
import csharp from '@shikijs/langs/csharp';
import css from '@shikijs/langs/css';
import dockerfile from '@shikijs/langs/dockerfile';
import go from '@shikijs/langs/go';
import ini from '@shikijs/langs/ini';
import java from '@shikijs/langs/java';
import javascript from '@shikijs/langs/javascript';
import json from '@shikijs/langs/json';
import kotlin from '@shikijs/langs/kotlin';
import less from '@shikijs/langs/less';
import makefile from '@shikijs/langs/makefile';
import markdown from '@shikijs/langs/markdown';
import php from '@shikijs/langs/php';
import python from '@shikijs/langs/python';
import ruby from '@shikijs/langs/ruby';
import rust from '@shikijs/langs/rust';
import scss from '@shikijs/langs/scss';
import sql from '@shikijs/langs/sql';
import svelte from '@shikijs/langs/svelte';
import swift from '@shikijs/langs/swift';
import typescript from '@shikijs/langs/typescript';
import vue from '@shikijs/langs/vue';
import xml from '@shikijs/langs/xml';
import yaml from '@shikijs/langs/yaml';

/**
 * One row per language. To add one, import `@shikijs/langs/<id>` (that module
 * already bundles the grammars it embeds) and append a row: id, extensions or
 * basenames, and `opener` when block comments continue across lines.
 * `.vue` and `.svelte` stay `xml`. The vue and svelte rows are whole-file grammars.
 */
export interface LangRow {
  id: string;
  grammar: LanguageRegistration | readonly LanguageRegistration[];
  ext?: readonly string[];
  names?: readonly string[];
  /** Per-line grammar when `id` is not one (astro → xml). */
  line?: string;
  opener?: string;
}

const C_BLOCK = '/*';

export const LANGS: readonly LangRow[] = [
  { id: 'astro', grammar: astro, ext: ['astro'], line: 'xml' },
  { id: 'bash', grammar: bash, ext: ['sh', 'zsh', 'bash'] },
  { id: 'cmake', grammar: cmake, ext: ['cmake'], names: ['cmakelists.txt'] },
  {
    id: 'cpp',
    grammar: cpp,
    ext: ['c', 'h', 'cc', 'cpp', 'hpp', 'hh', 'hxx', 'cxx', 'ino'],
    opener: C_BLOCK,
  },
  { id: 'csharp', grammar: csharp, ext: ['cs'], opener: C_BLOCK },
  { id: 'css', grammar: css, ext: ['css'], opener: C_BLOCK },
  { id: 'dockerfile', grammar: dockerfile, names: ['dockerfile'] },
  { id: 'go', grammar: go, ext: ['go'], opener: C_BLOCK },
  { id: 'ini', grammar: ini, ext: ['ini', 'cfg', 'conf', 'toml'] },
  { id: 'java', grammar: java, ext: ['java'], opener: C_BLOCK },
  {
    id: 'javascript',
    grammar: javascript,
    ext: ['js', 'jsx', 'mjs', 'cjs'],
    opener: C_BLOCK,
  },
  { id: 'json', grammar: json, ext: ['json'] },
  { id: 'kotlin', grammar: kotlin, ext: ['kt', 'kts'], opener: C_BLOCK },
  { id: 'less', grammar: less, ext: ['less'], opener: C_BLOCK },
  { id: 'makefile', grammar: makefile, names: ['makefile', 'gnumakefile'] },
  { id: 'markdown', grammar: markdown, ext: ['md', 'markdown', 'mdx'] },
  { id: 'php', grammar: php, ext: ['php'], opener: C_BLOCK },
  {
    id: 'properties',
    grammar: ini,
    ext: ['properties'],
    names: ['.gitignore', '.gitattributes', '.editorconfig'],
  },
  { id: 'python', grammar: python, ext: ['py', 'pyi'] },
  { id: 'ruby', grammar: ruby, ext: ['rb'] },
  { id: 'rust', grammar: rust, ext: ['rs'], opener: C_BLOCK },
  { id: 'scss', grammar: scss, ext: ['scss'], opener: C_BLOCK },
  { id: 'sql', grammar: sql, ext: ['sql'], opener: C_BLOCK },
  { id: 'swift', grammar: swift, ext: ['swift'], opener: C_BLOCK },
  { id: 'typescript', grammar: typescript, ext: ['ts', 'tsx', 'mts', 'cts'], opener: C_BLOCK },
  {
    id: 'xml',
    grammar: xml,
    ext: ['html', 'htm', 'svg', 'xml', 'vue', 'svelte'],
    opener: '<!--',
  },
  { id: 'yaml', grammar: yaml, ext: ['yml', 'yaml'] },
  { id: 'svelte', grammar: svelte },
  { id: 'vue', grammar: vue },
];

const seen = new Set<string>();

/** Grammars passed to the sync highlighter. Later copies of the same name are skipped. */
export const grammars: LanguageRegistration[] = [];

for (const lang of LANGS) {
  const list = Array.isArray(lang.grammar) ? lang.grammar : [lang.grammar];
  for (const grammar of list) {
    if (seen.has(grammar.name)) continue;
    seen.add(grammar.name);
    grammars.push(grammar);
  }
}
