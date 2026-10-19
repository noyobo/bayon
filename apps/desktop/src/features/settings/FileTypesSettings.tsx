import {
  type FileAssociation,
  filePatternError,
  normalizeFilePattern,
  type SyntaxLanguage,
} from '@bayon/core/fileAssociations';
import { Button, Input, SearchInput } from '@bayon/design-system';
import { useEffect, useState } from 'react';
import { syntaxLanguages } from '@/core/ipc';
import { BASENAME_TO_LANG, EXT_TO_LANG } from '@/shared/fileTypeRegistry';
import { languageOf } from '@/shared/highlight';
import { SettingCard } from './SettingCard';
import { SyntaxPicker } from './SyntaxPicker';
import { useSettings } from './store';

const MINI_PROGRAM_PATTERNS = new Set(['*.wxml', '*.tyml', '*.wxss', '*.tyss', '*.wxs', '*.sjs']);

export function builtinFileAssociations(languages: readonly SyntaxLanguage[]): FileAssociation[] {
  const rules = new Map<string, string>();
  const add = (pattern: string, language: string | null) => {
    const syntax = languages.find(
      (item) => item.id === language || item.extensions.includes(language ?? ''),
    );
    if (syntax) rules.set(pattern, syntax.id);
  };
  for (const language of languages) {
    for (const extension of language.extensions) {
      const token = extension.toLowerCase();
      // The shared resolver supports both exact basenames and last extensions.
      add(token, languageOf(token));
      add(`*.${token}`, languageOf(`file.${token}`));
    }
  }
  for (const [name, language] of Object.entries(BASENAME_TO_LANG)) add(name, language);
  for (const [extension, language] of Object.entries(EXT_TO_LANG)) add(`*.${extension}`, language);
  return [...rules].map(([pattern, language]) => ({ pattern, language }));
}

export function FileTypesSettings() {
  const rules = useSettings((state) => state.fileAssociations);
  const setRules = useSettings((state) => state.setFileAssociations);
  const [languages, setLanguages] = useState<SyntaxLanguage[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState('');
  const [showBuiltin, setShowBuiltin] = useState(false);
  const [adding, setAdding] = useState(false);
  const [pattern, setPattern] = useState('');
  const [language, setLanguage] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setLoadError(false);
    void syntaxLanguages()
      .then((items) => {
        if (cancelled) return;
        const unique = new Map(items.map((item) => [item.id, item]));
        unique.set('plaintext', { id: 'plaintext', label: 'Plain Text', extensions: ['txt'] });
        setLanguages([...unique.values()]);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [retry]);
  const builtins = builtinFileAssociations(languages);
  const defaults = new Map(builtins.map((rule) => [rule.pattern, rule.language]));
  const custom = new Map(rules.map((rule) => [rule.pattern, rule.language]));
  const rows = [...new Map([...builtins, ...rules].map((rule) => [rule.pattern, rule])).values()]
    .filter((rule) => {
      const syntax = languages.find((item) => item.id === rule.language);
      const haystack = `${rule.pattern} ${rule.language} ${syntax?.label ?? ''}`.toLowerCase();
      return (
        (!query || haystack.includes(query.trim().toLowerCase())) &&
        (query ||
          showBuiltin ||
          custom.has(rule.pattern) ||
          MINI_PROGRAM_PATTERNS.has(rule.pattern))
      );
    })
    .sort(
      (a, b) =>
        Number(custom.has(b.pattern)) - Number(custom.has(a.pattern)) ||
        a.pattern.localeCompare(b.pattern),
    );
  function setAssociation(pattern: string, language: string) {
    const rest = rules.filter((rule) => rule.pattern !== pattern);
    setRules([...rest, { pattern, language }]);
  }
  function add() {
    const normalized = normalizeFilePattern(pattern);
    const invalid = filePatternError(normalized);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (defaults.has(normalized) || custom.has(normalized)) {
      setError('This pattern already exists. Edit the matching row below.');
      setQuery(normalized);
      return;
    }
    if (!language) {
      setError('Choose a syntax language.');
      return;
    }
    setAssociation(normalized, language);
    setQuery('');
    setAdding(false);
    setPattern('');
    setLanguage('');
    setError(null);
  }
  return (
    <SettingCard
      settingId="file-associations"
      title="File type associations"
      description="Choose syntax for filenames and extensions. Applies immediately to Diff, Blame, and conflicts in every repository."
    >
      <div className="space-y-3">
        {loadError ? (
          <div role="alert" className="flex items-center gap-2 text-sm text-muted">
            Could not load supported syntax.{' '}
            <Button variant="secondary" onClick={() => setRetry((value) => value + 1)}>
              Retry
            </Button>
          </div>
        ) : languages.length === 0 ? (
          <p role="status" className="text-sm text-muted">
            Loading supported syntax…
          </p>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <SearchInput
                aria-label="Search file associations"
                placeholder="Search filenames or syntax…"
                className="flex-1"
                value={query}
                onChange={setQuery}
              />
              <Button
                variant="secondary"
                onClick={() => {
                  setAdding(true);
                  setError(null);
                }}
              >
                Add association
              </Button>
            </div>
            {adding && (
              <form
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  add();
                }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    autoFocus
                    aria-label="New filename pattern"
                    aria-invalid={!!error}
                    aria-describedby={error ? 'file-pattern-error' : undefined}
                    className="flex-1"
                    placeholder="*.custom or Dockerfile"
                    value={pattern}
                    onChange={(event) => {
                      setPattern(event.target.value);
                      setError(null);
                    }}
                  />
                  <div className="flex-1">
                    <SyntaxPicker
                      label="New association"
                      value={language}
                      languages={languages}
                      onChange={setLanguage}
                    />
                  </div>
                  <Button type="submit">Add</Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setAdding(false);
                      setError(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
                {error && (
                  <p id="file-pattern-error" role="alert" className="text-sm text-danger">
                    {error}
                  </p>
                )}
              </form>
            )}
            <p className="text-xs text-muted">
              Use *.ext, an exact filename, or * and ? wildcards. Patterns ignore case. Custom rules
              override built-ins; exact names and more specific patterns win.
            </p>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle text-muted">
                    <th className="py-2 font-medium">Filename pattern</th>
                    <th className="py-2 font-medium">Syntax</th>
                    <th className="py-2 font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((rule) => (
                    <tr key={rule.pattern} className="border-b border-border-subtle">
                      <td className="py-2 pr-2">
                        <span className="font-mono">{rule.pattern}</span>
                        <span className="ml-2 text-xs text-muted">
                          {custom.has(rule.pattern) ? 'Custom' : 'Built-in'}
                        </span>
                      </td>
                      <td className="py-2">
                        <SyntaxPicker
                          label={rule.pattern}
                          value={rule.language}
                          languages={languages}
                          onChange={(value) => setAssociation(rule.pattern, value)}
                        />
                      </td>
                      <td className="py-2 pl-2 text-right">
                        {custom.has(rule.pattern) && (
                          <Button
                            variant="ghost"
                            aria-label={`${defaults.has(rule.pattern) ? 'Reset' : 'Delete'} ${rule.pattern}`}
                            onClick={() =>
                              setRules(rules.filter((item) => item.pattern !== rule.pattern))
                            }
                          >
                            {defaults.has(rule.pattern) ? 'Reset' : 'Delete'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length === 0 && (
                <p className="py-3 text-sm text-muted" role="status">
                  No matching associations.
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              onClick={() => setShowBuiltin((value) => !value)}
              aria-expanded={showBuiltin}
            >
              {showBuiltin ? 'Hide other built-in associations' : 'Show all built-in associations'}
            </Button>
          </>
        )}
      </div>
    </SettingCard>
  );
}
