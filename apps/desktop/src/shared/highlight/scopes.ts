/** Longest prefix wins. TextMate scopes use dots, so `entity.name.tag` beats `entity.name`. */
const ROLES: readonly [string, string][] = [
  ['constant.other.color', 'hljs-number'],
  ['constant.numeric', 'hljs-number'],
  ['constant.language', 'hljs-literal'],
  ['entity.name.function', 'hljs-title'],
  ['entity.other.attribute-name.class', 'hljs-selector-class'],
  ['entity.other.attribute-name.id', 'hljs-selector-id'],
  ['entity.other.attribute-name.pseudo-class', 'hljs-selector-pseudo'],
  ['entity.other.attribute-name.pseudo-element', 'hljs-selector-pseudo'],
  ['entity.other.attribute-name', 'hljs-attr'],
  ['entity.name.tag', 'hljs-tag hljs-name'],
  ['support.type.property-name', 'hljs-attribute'],
  ['support.other.variable', 'hljs-variable'],
  ['support.function', 'hljs-title'],
  ['support.type', 'hljs-type'],
  ['support.class', 'hljs-type'],
  ['entity.name.type', 'hljs-type'],
  ['meta.preprocessor', 'hljs-meta'],
  ['keyword', 'hljs-keyword'],
  ['storage', 'hljs-keyword'],
  ['variable', 'hljs-variable'],
  ['comment', 'hljs-comment'],
  ['regexp', 'hljs-regexp'],
  ['string', 'hljs-string'],
];

function classForScope(scope: string): string | null {
  let best: string | null = null;
  let bestLen = 0;
  for (const [prefix, cls] of ROLES) {
    if (prefix.length <= bestLen) continue;
    if (scope === prefix || scope.startsWith(`${prefix}.`)) {
      best = cls;
      bestLen = prefix.length;
    }
  }
  return best;
}

/** Most specific scope first. Punctuation that only mentions a role does not steal it. */
export function classFor(scopes: readonly string[]): string | null {
  for (let i = scopes.length - 1; i >= 0; i--) {
    const cls = classForScope(scopes[i] ?? '');
    if (cls) return cls;
  }
  return null;
}
