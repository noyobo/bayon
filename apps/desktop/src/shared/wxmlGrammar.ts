import type { LanguageFn, Mode } from 'highlight.js';

/** WXML markup owns interpolation inside attribute strings as well as text. */
export const wxmlGrammar: LanguageFn = (hljs) => {
  const expression: Mode = {
    begin: /\{\{/,
    end: /\}\}/,
    subLanguage: 'javascript',
    excludeBegin: true,
    excludeEnd: true,
    contains: [
      hljs.APOS_STRING_MODE,
      hljs.QUOTE_STRING_MODE,
      { begin: /\{/, end: /\}/, contains: ['self', hljs.APOS_STRING_MODE, hljs.QUOTE_STRING_MODE] },
    ],
  };
  const attributes: Mode[] = [
    { className: 'attr', begin: /[\w:@.-]+(?=\s*=)/ },
    { className: 'string', begin: /"/, end: /"/, contains: [expression] },
    { className: 'string', begin: /'/, end: /'/, contains: [expression] },
    expression,
  ];
  return {
    name: 'WXML',
    contains: [
      hljs.COMMENT('<!--', '-->'),
      {
        begin: /<wxs\b(?=[^>]*\/>)/,
        end: /\/>/,
        className: 'tag',
        contains: attributes,
      },
      {
        begin: /<wxs\b/,
        end: />/,
        className: 'tag',
        contains: attributes,
        starts: {
          end: /<\/wxs\s*>/,
          returnEnd: true,
          subLanguage: 'javascript',
          contains: [
            hljs.APOS_STRING_MODE,
            hljs.QUOTE_STRING_MODE,
            hljs.C_BLOCK_COMMENT_MODE,
            hljs.C_LINE_COMMENT_MODE,
          ],
        },
      },
      expression,
      {
        className: 'tag',
        begin: /<\/?[A-Za-z][\w:.-]*/,
        end: /\/?>/,
        contains: attributes,
      },
      { className: 'symbol', begin: /&(?:[\w]+|#\d+|#x[\da-fA-F]+);/ },
    ],
  };
};
