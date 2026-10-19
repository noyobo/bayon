//! Batch TextMate classify. The UI thread only slices these runs.

use std::sync::OnceLock;

use serde::{Deserialize, Serialize};
use syntect::parsing::{
    ParseState, Scope, ScopeStack, ScopeStackOp, SyntaxDefinition, SyntaxReference, SyntaxSet,
};

mod engine;

/// Safety cap for one slice. The file batch only sends the first screen; a horizontal
/// pan sends the visible window, which can be wider than that screen.
const MAX_HIGHLIGHT_CHARS: usize = 480;
/// ponytail: a minified line can be a token per character. Past this the tail paints plain.
const MAX_RUNS: usize = 400;
const CHUNK_LINES: usize = 24;

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HighlightIn {
    pub text: String,
    pub language: Option<String>,
    pub kind: String,
    /// This line is not a continuation of the previous one. A hunk boundary and a
    /// horizontal window both set it, so a hidden gap cannot leave a comment open.
    #[serde(default)]
    pub fresh: bool,
    /// Bytes after `text` on the same line. Scanned for comment and string state, not parsed.
    #[serde(default)]
    pub tail: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HighlightRun {
    /// UTF-16 code-unit offsets, matching JavaScript string slicing in the UI.
    pub start: usize,
    pub end: usize,
    pub class_name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HighlightChunk {
    pub token: u64,
    pub generation: u64,
    pub from: usize,
    pub lines: Vec<Vec<HighlightRun>>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HighlightOut {
    pub lines: Vec<Vec<HighlightRun>>,
    pub cancelled: bool,
    pub parsed_lines: usize,
    pub reused_lines: usize,
}

/// A multiline token the prefix parser did not see closed. Ordinary quotes end at the newline.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Hold {
    Block,
    Template,
    Triple(u8),
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct Stream {
    lang: String,
    parse: ParseState,
    stack: ScopeStack,
    carry: Option<Hold>,
}

/// Longest prefix wins. TextMate scopes use dots, so `entity.name.tag` beats `entity.name`.
const ROLES: &[(&str, &str)] = &[
    ("constant.other.color", "hljs-number"),
    ("constant.numeric", "hljs-number"),
    ("constant.language", "hljs-literal"),
    ("entity.name.function", "hljs-title"),
    ("entity.other.attribute-name.class", "hljs-selector-class"),
    ("entity.other.attribute-name.id", "hljs-selector-id"),
    (
        "entity.other.attribute-name.pseudo-class",
        "hljs-selector-pseudo",
    ),
    (
        "entity.other.attribute-name.pseudo-element",
        "hljs-selector-pseudo",
    ),
    ("entity.other.attribute-name", "hljs-attr"),
    ("entity.name.tag", "hljs-tag hljs-name"),
    ("support.type.property-name", "hljs-attribute"),
    ("support.other.variable", "hljs-variable"),
    ("support.function", "hljs-title"),
    ("support.type", "hljs-type"),
    ("support.class", "hljs-type"),
    ("entity.name.type", "hljs-type"),
    ("meta.preprocessor", "hljs-meta"),
    ("keyword", "hljs-keyword"),
    ("storage", "hljs-keyword"),
    ("variable", "hljs-variable"),
    ("comment", "hljs-comment"),
    ("regexp", "hljs-regexp"),
    ("string", "hljs-string"),
    // Markup grammars (Markdown, AsciiDoc, rst, Org, …) share these scopes.
    ("entity.name.section", "hljs-section"),
    ("markup.heading", "hljs-section"),
    ("markup.bold", "hljs-strong"),
    ("markup.italic", "hljs-emphasis"),
    ("markup.raw", "hljs-code"),
    ("markup.underline.link", "hljs-link"),
    ("markup.quote", "hljs-quote"),
    ("meta.link", "hljs-link"),
    ("punctuation.definition.list_item", "hljs-bullet"),
];

fn syntax_set() -> &'static SyntaxSet {
    static SET: OnceLock<SyntaxSet> = OnceLock::new();
    SET.get_or_init(|| {
        let mut builder = two_face::syntax::extra_newlines().into_builder();
        let wxml = SyntaxDefinition::load_from_str(
            include_str!("syntaxes/WXML.sublime-syntax"),
            true,
            None,
        )
        .expect("bundled WXML grammar must be valid");
        builder.add(wxml);
        builder.build()
    })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyntaxLanguage {
    pub id: String,
    pub label: String,
    pub extensions: Vec<String>,
}

pub fn syntax_languages() -> Vec<SyntaxLanguage> {
    let set = syntax_set();
    // Preserve the frontend ids used by embedded-language and comment handling.
    let aliases = [
        "javascript",
        "typescript",
        "rust",
        "python",
        "go",
        "java",
        "csharp",
        "cpp",
        "css",
        "less",
        "scss",
        "xml",
        "json",
        "yaml",
        "bash",
        "markdown",
        "sql",
        "ruby",
        "php",
        "kotlin",
        "swift",
        "ini",
        "properties",
        "dockerfile",
        "makefile",
        "cmake",
        "vue",
        "svelte",
        "toml",
        "wxml",
    ];
    let mut languages: Vec<_> = set
        .syntaxes()
        .iter()
        .filter(|syntax| !syntax.hidden)
        .map(|syntax| {
            let id = aliases
                .iter()
                .find(|alias| {
                    syntax_for(set, alias).is_some_and(|resolved| resolved.name == syntax.name)
                })
                .copied()
                .unwrap_or(&syntax.name);
            SyntaxLanguage {
                id: if syntax.name == "Plain Text" {
                    "plaintext".into()
                } else {
                    id.into()
                },
                label: syntax.name.clone(),
                extensions: syntax.file_extensions.clone(),
            }
        })
        .collect();
    // Astro shares HTML markup but has its own frontmatter policy.
    languages.push(SyntaxLanguage {
        id: "astro".into(),
        label: "Astro".into(),
        extensions: vec!["astro".into()],
    });
    languages
}

fn syntax_for<'a>(set: &'a SyntaxSet, lang: &str) -> Option<&'a SyntaxReference> {
    if lang.is_empty() {
        return None;
    }
    // highlight.js ids that are not a syntect file type or syntax name.
    // Every other id is resolved from the bundled set (name, then extension).
    let token = match lang {
        "csharp" => "C#",
        "xml" | "astro" => "HTML",
        _ => lang,
    };
    set.find_syntax_by_token(token)
}

fn class_for_scope(scope: &str) -> Option<&'static str> {
    let mut best: Option<&'static str> = None;
    let mut best_len = 0usize;
    for (prefix, class_name) in ROLES {
        if prefix.len() <= best_len {
            continue;
        }
        if scope == *prefix || scope.starts_with(&format!("{prefix}.")) {
            best = Some(class_name);
            best_len = prefix.len();
        }
    }
    best
}

fn class_for(stack: &ScopeStack) -> Option<String> {
    for scope in stack.as_slice().iter().rev() {
        if let Some(class_name) = class_for_scope(&scope_string(*scope)) {
            return Some(class_name.to_string());
        }
    }
    None
}

fn scope_string(scope: Scope) -> String {
    scope.build_string()
}

fn open_stream(set: &SyntaxSet, lang: &str) -> Option<Stream> {
    let syntax = syntax_for(set, lang)?;
    Some(Stream {
        lang: lang.to_string(),
        parse: ParseState::new(syntax),
        stack: ScopeStack::new(),
        carry: None,
    })
}

fn reset_parse(stream: &mut Stream, set: &SyntaxSet) {
    if let Some(syntax) = syntax_for(set, &stream.lang) {
        stream.parse = ParseState::new(syntax);
        stream.stack = ScopeStack::new();
    }
}

#[derive(Clone, Copy)]
enum Frame {
    Code,
    Block,
    Quote(u8),
    /// Backtick string. The number is how many `${` braces are still open.
    Tpl(u32),
    Triple(u8),
}

struct Scan {
    /// Byte index where the incoming hold ended. `None` means it covers `text`.
    closed_at: Option<usize>,
    end: Option<Hold>,
}

fn uses_block(lang: &str) -> bool {
    !matches!(
        lang,
        "python"
            | "yaml"
            | "toml"
            | "bash"
            | "ruby"
            | "ini"
            | "properties"
            | "makefile"
            | "dockerfile"
            | "markdown"
            | "json"
            | "cmake"
    )
}

fn uses_slash(lang: &str) -> bool {
    uses_block(lang) && !matches!(lang, "css" | "sql" | "xml")
}

fn uses_hash(lang: &str) -> bool {
    matches!(
        lang,
        "python"
            | "yaml"
            | "toml"
            | "bash"
            | "ruby"
            | "ini"
            | "properties"
            | "makefile"
            | "dockerfile"
            | "cmake"
    )
}

fn uses_template(lang: &str) -> bool {
    matches!(lang, "javascript" | "typescript")
}

fn holds(stack: &[Frame]) -> bool {
    stack
        .iter()
        .any(|frame| matches!(frame, Frame::Block | Frame::Tpl(_) | Frame::Triple(_)))
}

/// Byte walk for comment and string state. Not a parser.
/// ponytail: a template that ends inside `${}` does not carry, and Rust raw strings
/// are not recognized. Upgrade path is a real grammar, which is the cost this scan avoids.
fn scan(text: &str, lang: &str, start: Option<Hold>) -> Scan {
    let bytes = text.as_bytes();
    let block = uses_block(lang);
    let slash = uses_slash(lang);
    let hash = uses_hash(lang);
    let template = uses_template(lang);
    let python = lang == "python";
    let mut stack = match start {
        Some(Hold::Block) => vec![Frame::Block],
        Some(Hold::Template) => vec![Frame::Tpl(0)],
        Some(Hold::Triple(q)) => vec![Frame::Triple(q)],
        None => vec![Frame::Code],
    };
    let mut root_open = start.is_some();
    let mut closed_at = None;
    let mut i = 0usize;
    while i < bytes.len() {
        match stack.last().copied() {
            None | Some(Frame::Code) => {
                if stack.is_empty() {
                    stack.push(Frame::Code);
                }
                if (slash && starts_with(bytes, i, b"//")) || (hash && bytes[i] == b'#') {
                    break;
                }
                if block && starts_with(bytes, i, b"/*") {
                    stack.push(Frame::Block);
                    i += 2;
                    continue;
                }
                if template && bytes[i] == b'`' {
                    stack.push(Frame::Tpl(0));
                    i += 1;
                    continue;
                }
                if let Some(next) = open_quote(bytes, i, python) {
                    stack.push(next.0);
                    i += next.1;
                    continue;
                }
                i += 1;
            }
            Some(Frame::Block) => {
                if starts_with(bytes, i, b"*/") {
                    i += 2;
                    pop_frame(&mut stack, &mut root_open, &mut closed_at, i);
                } else {
                    i += 1;
                }
            }
            Some(Frame::Quote(quote)) => {
                if bytes[i] == b'\\' {
                    i = (i + 2).min(bytes.len());
                    continue;
                }
                if bytes[i] == quote {
                    i += 1;
                    pop_frame(&mut stack, &mut root_open, &mut closed_at, i);
                } else {
                    i += 1;
                }
            }
            Some(Frame::Triple(quote)) => {
                if bytes[i] == b'\\' {
                    i = (i + 2).min(bytes.len());
                    continue;
                }
                if starts_with(bytes, i, &[quote, quote, quote]) {
                    i += 3;
                    pop_frame(&mut stack, &mut root_open, &mut closed_at, i);
                } else {
                    i += 1;
                }
            }
            Some(Frame::Tpl(0)) => {
                if bytes[i] == b'\\' {
                    i = (i + 2).min(bytes.len());
                    continue;
                }
                if bytes[i] == b'`' {
                    i += 1;
                    pop_frame(&mut stack, &mut root_open, &mut closed_at, i);
                    continue;
                }
                if bytes[i] == b'$' && bytes.get(i + 1) == Some(&b'{') {
                    *stack.last_mut().expect("template") = Frame::Tpl(1);
                    i += 2;
                    continue;
                }
                i += 1;
            }
            Some(Frame::Tpl(depth)) => {
                if slash && starts_with(bytes, i, b"//") {
                    break;
                }
                if block && starts_with(bytes, i, b"/*") {
                    stack.push(Frame::Block);
                    i += 2;
                    continue;
                }
                if template && bytes[i] == b'`' {
                    stack.push(Frame::Tpl(0));
                    i += 1;
                    continue;
                }
                if bytes[i] == b'"' || bytes[i] == b'\'' {
                    stack.push(Frame::Quote(bytes[i]));
                    i += 1;
                    continue;
                }
                if bytes[i] == b'{' {
                    *stack.last_mut().expect("template") = Frame::Tpl(depth.saturating_add(1));
                    i += 1;
                    continue;
                }
                if bytes[i] == b'}' {
                    *stack.last_mut().expect("template") = Frame::Tpl(depth.saturating_sub(1));
                    i += 1;
                    continue;
                }
                i += 1;
            }
        }
    }
    Scan {
        closed_at,
        end: match stack.last() {
            Some(Frame::Block) => Some(Hold::Block),
            Some(Frame::Tpl(0)) => Some(Hold::Template),
            Some(Frame::Triple(quote)) => Some(Hold::Triple(*quote)),
            _ => None,
        },
    }
}

fn pop_frame(
    stack: &mut Vec<Frame>,
    root_open: &mut bool,
    closed_at: &mut Option<usize>,
    at: usize,
) {
    stack.pop();
    if *root_open && !holds(stack) {
        *closed_at = Some(at);
        *root_open = false;
    }
}

fn starts_with(bytes: &[u8], index: usize, needle: &[u8]) -> bool {
    bytes.get(index..index + needle.len()) == Some(needle)
}

fn open_quote(bytes: &[u8], index: usize, python: bool) -> Option<(Frame, usize)> {
    let quote = *bytes.get(index)?;
    if quote != b'"' && quote != b'\'' {
        return None;
    }
    if python && starts_with(bytes, index, &[quote, quote, quote]) {
        return Some((Frame::Triple(quote), 3));
    }
    Some((Frame::Quote(quote), 1))
}

fn hold_class(hold: Hold) -> &'static str {
    match hold {
        Hold::Block => "hljs-comment",
        Hold::Template | Hold::Triple(_) => "hljs-string",
    }
}

fn scan_line(text: &str, tail: &str, lang: &str, start: Option<Hold>) -> Scan {
    if tail.is_empty() {
        return scan(text, lang, start);
    }
    let mut full = String::with_capacity(text.len() + tail.len());
    full.push_str(text);
    full.push_str(tail);
    scan(&full, lang, start)
}

fn ensure(stream: &mut Option<Stream>, set: &SyntaxSet, lang: &str) {
    if lang.is_empty() {
        *stream = None;
        return;
    }
    if stream.as_ref().is_some_and(|item| item.lang == lang) {
        return;
    }
    *stream = open_stream(set, lang);
}

fn clip_text(text: &str) -> (&str, bool) {
    if text.len() <= MAX_HIGHLIGHT_CHARS {
        return (text, false);
    }
    match text.char_indices().nth(MAX_HIGHLIGHT_CHARS) {
        Some((idx, _)) => (&text[..idx], true),
        None => (text, false),
    }
}

fn parse_shown(stream: &mut Stream, set: &SyntaxSet, text: &str) -> Vec<HighlightRun> {
    let mut owned = String::new();
    let line: &str = if text.ends_with('\n') {
        text
    } else {
        owned.push_str(text);
        owned.push('\n');
        &owned
    };
    let ops = match stream.parse.parse_line(line, set) {
        Ok(ops) => ops,
        Err(_) => return Vec::new(),
    };
    take_runs(text, &ops, &mut stream.stack)
}

/// Parse the visible prefix. A clipped line keeps only a block comment or a continuing
/// string, recovered by scanning the tail. Ordinary quotes end at the newline.
fn feed(
    stream: &mut Option<Stream>,
    set: &SyntaxSet,
    lang: &str,
    text: &str,
    tail: &str,
) -> Vec<HighlightRun> {
    ensure(stream, set, lang);
    let Some(current) = stream.as_mut() else {
        return Vec::new();
    };
    let (shown, truncated) = clip_text(text);
    let clipped = truncated || !tail.is_empty();
    let incoming = current.carry;
    if incoming.is_none() && !clipped {
        return parse_shown(current, set, shown);
    }
    let scanned = scan_line(text, tail, lang, incoming);
    let mut runs = Vec::new();
    let mut keep_syntect = false;
    if let Some(hold) = incoming {
        let cut = scanned.closed_at.filter(|at| *at <= shown.len());
        match cut {
            Some(at) => {
                let chars = shown[..at].encode_utf16().count();
                if chars > 0 {
                    runs.push(HighlightRun {
                        start: 0,
                        end: chars,
                        class_name: hold_class(hold).to_string(),
                    });
                }
                if at < shown.len() {
                    let mut more = parse_shown(current, set, &shown[at..]);
                    for run in &mut more {
                        run.start += chars;
                        run.end += chars;
                    }
                    runs.append(&mut more);
                    keep_syntect = !clipped && scanned.end.is_none();
                }
            }
            None => {
                if !shown.is_empty() {
                    runs.push(HighlightRun {
                        start: 0,
                        end: shown.encode_utf16().count(),
                        class_name: hold_class(hold).to_string(),
                    });
                }
            }
        }
    } else {
        runs = parse_shown(current, set, shown);
    }
    current.carry = scanned.end;
    if !keep_syntect {
        reset_parse(current, set);
    }
    runs
}

fn take_runs(
    text: &str,
    ops: &[(usize, ScopeStackOp)],
    stack: &mut ScopeStack,
) -> Vec<HighlightRun> {
    let limit = text.len();
    let mut runs: Vec<HighlightRun> = Vec::new();
    let mut byte_pos = 0usize;
    let mut char_pos = 0usize;
    let mut op_i = 0usize;
    while byte_pos < limit {
        while op_i < ops.len() && ops[op_i].0 <= byte_pos {
            let _ = stack.apply(&ops[op_i].1);
            op_i += 1;
        }
        let next_byte = ops
            .get(op_i)
            .map(|(at, _)| (*at).min(limit))
            .unwrap_or(limit);
        if next_byte <= byte_pos {
            break;
        }
        let start_char = char_pos;
        char_pos += text[byte_pos..next_byte].encode_utf16().count();
        if let Some(class_name) = class_for(stack) {
            if let Some(last) = runs.last_mut() {
                if last.class_name == class_name && last.end == start_char {
                    last.end = char_pos;
                } else {
                    runs.push(HighlightRun {
                        start: start_char,
                        end: char_pos,
                        class_name,
                    });
                }
            } else {
                runs.push(HighlightRun {
                    start: start_char,
                    end: char_pos,
                    class_name,
                });
            }
        }
        byte_pos = next_byte;
    }
    if runs.len() > MAX_RUNS {
        runs.truncate(MAX_RUNS);
    }
    while op_i < ops.len() {
        let _ = stack.apply(&ops[op_i].1);
        op_i += 1;
    }
    runs
}

/// Classify `lines` in order. Higher generations supersede older work for the same token,
/// even when listener registration or blocking task scheduling reverses arrival order.
/// `on_chunk` fires every [`CHUNK_LINES`] so the first screen can paint before the file ends.
pub fn highlight_lines(
    token: u64,
    generation: u64,
    lines: Vec<HighlightIn>,
    on_chunk: impl FnMut(usize, &[Vec<HighlightRun>]) + Send + 'static,
) -> HighlightOut {
    static ENGINE: OnceLock<engine::HighlightWorker> = OnceLock::new();
    ENGINE
        .get_or_init(engine::HighlightWorker::default)
        .classify(token, generation, lines, on_chunk)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wxml_interpolates_attribute_values_and_keeps_comment_text_literal() {
        let set = syntax_set();
        let mut stream = open_stream(set, "wxml").expect("bundled WXML syntax");
        let runs = parse_shown(
            &mut stream,
            set,
            "<view wx:if=\"{{ count > 0 }}\">{{ true }}</view>",
        );
        assert!(runs.iter().any(|run| run.class_name.contains("hljs-name")));
        assert!(runs.iter().any(|run| run.class_name == "hljs-keyword"));
        assert!(runs.iter().any(|run| run.class_name == "hljs-number"));
        assert!(runs.iter().any(|run| run.class_name == "hljs-literal"));
        let comment = parse_shown(&mut stream, set, "<!-- {{ true }} -->");
        assert!(!comment.iter().any(|run| run.class_name == "hljs-literal"));
        assert!(comment.iter().any(|run| run.class_name == "hljs-comment"));
    }

    #[test]
    fn wxml_wxs_does_not_end_at_a_tag_inside_a_string() {
        let set = syntax_set();
        let mut stream = open_stream(set, "wxml").unwrap();
        parse_shown(&mut stream, set, "<wxs module=\"m\">");
        parse_shown(&mut stream, set, "var text = \"</wxs>\";");
        let script = parse_shown(&mut stream, set, "var count = 2;");
        assert!(script.iter().any(|run| run.class_name == "hljs-keyword"));
        parse_shown(&mut stream, set, "</wxs>");
        let markup = parse_shown(&mut stream, set, "<view>{{ 3 }}</view>");
        assert!(markup
            .iter()
            .any(|run| run.class_name.contains("hljs-name")));
        assert!(markup.iter().any(|run| run.class_name == "hljs-number"));
    }

    #[test]
    fn language_picker_lists_only_resolvable_unique_syntax_ids() {
        let languages = syntax_languages();
        let mut ids = std::collections::HashSet::new();
        assert!(languages.iter().any(|language| language.id == "wxml"));
        for language in languages {
            assert!(ids.insert(language.id.clone()), "duplicate {}", language.id);
            if language.id != "plaintext" {
                assert!(
                    syntax_for(syntax_set(), &language.id).is_some(),
                    "{}",
                    language.id
                );
            }
        }
    }

    #[test]
    fn older_generation_cannot_replace_a_newer_request() {
        let token = 9_000_001;
        let emitted = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
        let request = |generation| {
            let emitted = std::sync::Arc::clone(&emitted);
            highlight_lines(
                token,
                generation,
                vec![line("const x = 1;", "javascript", "context")],
                move |_, _| {
                    emitted.lock().unwrap().push(generation);
                },
            )
        };
        assert!(!request(2).cancelled);
        assert!(request(1).cancelled);
        assert_eq!(*emitted.lock().unwrap(), vec![2]);
    }

    #[test]
    fn markdown_heading_keeps_emoji_inside_the_highlight_run() {
        let text = "## 1. 资源包管理 🧩";
        let mut stream = open_stream(syntax_set(), "markdown").expect("markdown syntax");
        let runs = parse_shown(&mut stream, syntax_set(), text);
        let heading = runs
            .iter()
            .find(|run| run.class_name == "hljs-section")
            .expect("heading run");
        assert_eq!(heading.start, 0);
        assert_eq!(heading.end, text.encode_utf16().count());
    }

    #[test]
    fn emoji_before_code_keeps_utf16_highlight_offsets() {
        let text = "\"🧩\"; const x = 1;";
        let mut stream = open_stream(syntax_set(), "javascript").expect("javascript syntax");
        let runs = parse_shown(&mut stream, syntax_set(), text);
        let keyword = runs
            .iter()
            .find(|run| run.class_name == "hljs-keyword")
            .expect("keyword run");
        let prefix = text.split("const").next().unwrap();
        assert_eq!(keyword.start, prefix.encode_utf16().count());
        assert_eq!(keyword.end, keyword.start + "const".len());
    }

    #[test]
    fn carried_comment_with_emoji_uses_utf16_offsets() {
        let set = syntax_set();
        let mut stream = open_stream(set, "javascript");
        stream.as_mut().unwrap().carry = Some(Hold::Block);
        let text = "🧩 still open";
        let runs = feed(&mut stream, set, "javascript", text, "");
        assert_eq!(runs[0].end, text.encode_utf16().count());

        let text = "🧩 */ const x = 1;";
        let runs = feed(&mut stream, set, "javascript", text, "");
        assert_eq!(runs[0].end, "🧩 */".encode_utf16().count());
        let keyword = runs
            .iter()
            .find(|run| run.class_name == "hljs-keyword")
            .expect("keyword after comment");
        assert_eq!(keyword.start, "🧩 */ ".encode_utf16().count());
        assert_eq!(keyword.end, keyword.start + "const".len());
    }

    fn line(text: &str, language: &str, kind: &str) -> HighlightIn {
        HighlightIn {
            text: text.to_string(),
            language: Some(language.to_string()),
            kind: kind.to_string(),
            fresh: false,
            tail: String::new(),
        }
    }

    fn lined(text: &str, tail: &str, language: &str, kind: &str) -> HighlightIn {
        let mut line = line(text, language, kind);
        line.tail = tail.to_string();
        line
    }

    fn paint(token: u64, lines: Vec<HighlightIn>) -> HighlightOut {
        highlight_lines(token, 1, lines, |_, _| {})
    }

    #[test]
    fn javascript_const_is_a_keyword() {
        let out = paint(11, vec![line("const name = 1;", "javascript", "context")]);
        assert!(!out.cancelled);
        let runs = &out.lines[0];
        let keyword = runs
            .iter()
            .find(|run| run.class_name == "hljs-keyword")
            .expect("keyword run");
        assert_eq!(&"const name = 1;"[keyword.start..keyword.end], "const");
    }

    #[test]
    fn a_jsdoc_body_stays_documentation_and_a_link_keeps_its_name() {
        let link = " * Otherwise the first later line under {@link MAX_LINE_DISTANCE} wins, and";
        let out = paint(
            91,
            vec![
                line("/**", "typescript", "context"),
                line(
                    " * Token Dice distance. 0 is the same bag of tokens, 1 shares nothing.",
                    "typescript",
                    "context",
                ),
                line(link, "typescript", "context"),
                line(" */", "typescript", "context"),
                line("const PAIR_SIMILARITY = 0.6;", "typescript", "addition"),
            ],
        );
        assert!(
            has_class(&out.lines[1], "hljs-comment"),
            "{:?}",
            out.lines[1]
        );
        let name = out.lines[2]
            .iter()
            .find(|run| run.class_name == "hljs-variable")
            .expect("link name");
        assert_eq!(&link[name.start..name.end], "MAX_LINE_DISTANCE");
        assert!(
            has_class(&out.lines[2], "hljs-keyword"),
            "{:?}",
            out.lines[2]
        );
        assert!(
            has_class(&out.lines[4], "hljs-keyword"),
            "{:?}",
            out.lines[4]
        );
        assert!(
            !has_class(&out.lines[4], "hljs-comment"),
            "{:?}",
            out.lines[4]
        );
        let slash = paint(92, vec![line("// note", "typescript", "context")]);
        assert!(
            has_class(&slash.lines[0], "hljs-comment"),
            "{:?}",
            slash.lines[0]
        );
    }

    /// Minus and plus each keep a highlighter. A doc comment opened on the
    /// deletion side must not paint the addition as documentation.
    #[test]
    fn a_doc_comment_on_one_side_does_not_paint_the_other() {
        let out = paint(
            93,
            vec![
                line("/**", "typescript", "deletion"),
                line("const added = 1;", "typescript", "addition"),
                line(" * still the old comment", "typescript", "deletion"),
                line("const more = 2;", "typescript", "addition"),
            ],
        );
        assert!(
            has_class(&out.lines[1], "hljs-keyword"),
            "{:?}",
            out.lines[1]
        );
        assert!(
            !has_class(&out.lines[1], "hljs-comment"),
            "{:?}",
            out.lines[1]
        );
        assert!(
            out.lines[2]
                .iter()
                .all(|run| run.class_name == "hljs-comment"),
            "{:?}",
            out.lines[2]
        );
        assert!(
            has_class(&out.lines[3], "hljs-keyword"),
            "{:?}",
            out.lines[3]
        );
        assert!(
            !has_class(&out.lines[3], "hljs-comment"),
            "{:?}",
            out.lines[3]
        );
    }

    /// A context line updates both highlighters, then `*/` ends both.
    #[test]
    fn a_context_doc_comment_paints_both_sides_and_then_closes() {
        let out = paint(
            94,
            vec![
                line("/**", "typescript", "context"),
                line(" * old words", "typescript", "deletion"),
                line(" * new words", "typescript", "addition"),
                line(" */", "typescript", "context"),
                line("const oldName = 1;", "typescript", "deletion"),
                line("const newName = 2;", "typescript", "addition"),
            ],
        );
        assert!(
            out.lines[1]
                .iter()
                .all(|run| run.class_name == "hljs-comment"),
            "{:?}",
            out.lines[1]
        );
        assert!(
            out.lines[2]
                .iter()
                .all(|run| run.class_name == "hljs-comment"),
            "{:?}",
            out.lines[2]
        );
        assert!(
            has_class(&out.lines[4], "hljs-keyword"),
            "{:?}",
            out.lines[4]
        );
        assert!(
            !has_class(&out.lines[4], "hljs-comment"),
            "{:?}",
            out.lines[4]
        );
        assert!(
            has_class(&out.lines[5], "hljs-keyword"),
            "{:?}",
            out.lines[5]
        );
        assert!(
            !has_class(&out.lines[5], "hljs-comment"),
            "{:?}",
            out.lines[5]
        );
    }

    /// The next hunk starts fresh. An unclosed comment above the fold stays there.
    #[test]
    fn a_fresh_hunk_does_not_keep_the_previous_comment() {
        let text = "function tokenDistance(a: readonly string[], b: readonly string[]): number {";
        let mut code = line(text, "typescript", "deletion");
        code.fresh = true;
        let out = paint(
            96,
            vec![
                line("/**", "typescript", "context"),
                line(
                    " * ponytail: past this many candidate pairs the gap zips by position.",
                    "typescript",
                    "context",
                ),
                code,
            ],
        );
        assert!(
            has_class(&out.lines[1], "hljs-comment"),
            "{:?}",
            out.lines[1]
        );
        assert!(
            has_class(&out.lines[2], "hljs-keyword"),
            "{:?}",
            out.lines[2]
        );
        assert!(
            !has_class(&out.lines[2], "hljs-comment"),
            "{:?}",
            out.lines[2]
        );
        assert_eq!(
            covered(&out.lines[2], "hljs-keyword", text),
            Some("function")
        );
        assert_eq!(
            covered(&out.lines[2], "hljs-title", text),
            Some("tokenDistance")
        );
    }

    /// Without `fresh`, the open comment keeps painting later lines. That is why a hunk sets it.
    #[test]
    fn an_unclosed_comment_paints_the_next_line_until_fresh() {
        let code = "function wordsOf(text: string): Set<string> {";
        let open = vec![
            line("/**", "typescript", "context"),
            line(
                " * ponytail: past this many candidate pairs the gap zips by position.",
                "typescript",
                "context",
            ),
            line(code, "typescript", "addition"),
        ];
        let carried = paint(98, open);
        assert!(
            carried.lines[2]
                .iter()
                .all(|run| run.class_name == "hljs-comment"),
            "{:?}",
            carried.lines[2]
        );

        let mut restarted = line(code, "typescript", "addition");
        restarted.fresh = true;
        let out = paint(
            99,
            vec![
                line("/**", "typescript", "context"),
                line(
                    " * ponytail: past this many candidate pairs the gap zips by position.",
                    "typescript",
                    "context",
                ),
                restarted,
            ],
        );
        assert_eq!(
            covered(&out.lines[2], "hljs-keyword", code),
            Some("function")
        );
        assert_eq!(covered(&out.lines[2], "hljs-title", code), Some("wordsOf"));
        assert!(
            !has_class(&out.lines[2], "hljs-comment"),
            "{:?}",
            out.lines[2]
        );
    }

    /// `fresh` clears both streams. The following line of the new hunk stays code.
    #[test]
    fn a_fresh_hunk_resets_both_streams() {
        let added = "function wordsOf(text: string): Set<string> {";
        let removed =
            "function tokenDistance(a: readonly string[], b: readonly string[]): number {";
        let mut first = line(added, "typescript", "addition");
        first.fresh = true;
        let out = paint(
            100,
            vec![
                line("/**", "typescript", "context"),
                line(
                    " * ponytail: past this many candidate pairs the gap zips by position.",
                    "typescript",
                    "context",
                ),
                first,
                line(removed, "typescript", "deletion"),
            ],
        );
        assert_eq!(covered(&out.lines[2], "hljs-title", added), Some("wordsOf"));
        assert!(
            !has_class(&out.lines[2], "hljs-comment"),
            "{:?}",
            out.lines[2]
        );
        assert_eq!(
            covered(&out.lines[3], "hljs-title", removed),
            Some("tokenDistance")
        );
        assert!(
            !has_class(&out.lines[3], "hljs-comment"),
            "{:?}",
            out.lines[3]
        );
    }

    /// A new language is a new highlighter, same as a hunk boundary.
    #[test]
    fn a_language_change_drops_an_open_comment() {
        let out = paint(
            101,
            vec![
                line("/**", "typescript", "context"),
                line("return 1", "python", "addition"),
            ],
        );
        assert!(
            has_class(&out.lines[1], "hljs-keyword"),
            "{:?}",
            out.lines[1]
        );
        assert!(
            !has_class(&out.lines[1], "hljs-comment"),
            "{:?}",
            out.lines[1]
        );
    }

    /// A line comment ends at the newline, on both `//` and `#`.
    #[test]
    fn a_line_comment_ends_so_the_next_line_is_code() {
        let ts = paint(
            95,
            vec![
                line("// hidden", "typescript", "context"),
                line("const shown = 1;", "typescript", "context"),
            ],
        );
        assert!(has_class(&ts.lines[0], "hljs-comment"), "{:?}", ts.lines[0]);
        assert!(has_class(&ts.lines[1], "hljs-keyword"), "{:?}", ts.lines[1]);
        assert!(
            !has_class(&ts.lines[1], "hljs-comment"),
            "{:?}",
            ts.lines[1]
        );

        let py = paint(
            97,
            vec![
                line("# hidden", "python", "context"),
                line("return 1", "python", "addition"),
            ],
        );
        assert!(has_class(&py.lines[1], "hljs-keyword"), "{:?}", py.lines[1]);
        assert!(
            !has_class(&py.lines[1], "hljs-comment"),
            "{:?}",
            py.lines[1]
        );
    }

    #[test]
    fn a_block_comment_continues_onto_the_next_line() {
        let out = paint(
            12,
            vec![
                line("/* start", "javascript", "context"),
                line(" still", "javascript", "context"),
            ],
        );
        assert!(!out.cancelled);
        let second = &out.lines[1];
        assert!(
            second.iter().any(|run| run.class_name == "hljs-comment"),
            "second line runs: {second:?}"
        );
    }

    #[test]
    fn a_missing_language_stays_plain() {
        let out = paint(
            13,
            vec![line("const name = 1;", "not-a-language", "context")],
        );
        assert!(!out.cancelled);
        assert!(out.lines[0].is_empty());
    }

    #[test]
    fn a_long_line_stays_inside_the_visible_clip() {
        let text = format!("const {}", "a".repeat(20_000));
        let out = paint(14, vec![line(&text, "javascript", "context")]);
        assert!(!out.cancelled);
        assert!(out.lines[0]
            .iter()
            .all(|run| run.end <= MAX_HIGHLIGHT_CHARS));
        assert!(out.lines[0]
            .iter()
            .any(|run| run.class_name == "hljs-keyword"));
    }

    #[test]
    fn a_closer_past_the_clip_does_not_paint_the_next_line_as_a_comment() {
        let long = format!("/* {}*/ const hidden = 1;", "a".repeat(500));
        let out = paint(
            15,
            vec![
                line(&long, "javascript", "context"),
                line("const x = 1;", "javascript", "context"),
            ],
        );
        assert!(
            has_class(&out.lines[1], "hljs-keyword"),
            "{:?}",
            out.lines[1]
        );
    }

    #[test]
    fn a_clipped_unclosed_comment_continues() {
        let long = format!("/* {}", "a".repeat(500));
        let out = paint(
            16,
            vec![
                line(&long, "javascript", "context"),
                line("const x = 1;", "javascript", "context"),
            ],
        );
        assert!(
            has_class(&out.lines[1], "hljs-comment"),
            "{:?}",
            out.lines[1]
        );
        assert!(
            !has_class(&out.lines[1], "hljs-keyword"),
            "{:?}",
            out.lines[1]
        );
    }

    #[test]
    fn a_carried_comment_closes_on_the_next_line() {
        let long = format!("/* {}", "a".repeat(500));
        let out = paint(
            17,
            vec![
                line(&long, "javascript", "context"),
                line("still */ const x = 1;", "javascript", "context"),
            ],
        );
        assert!(
            has_class(&out.lines[1], "hljs-comment"),
            "{:?}",
            out.lines[1]
        );
        assert!(
            has_class(&out.lines[1], "hljs-keyword"),
            "{:?}",
            out.lines[1]
        );
    }

    #[test]
    fn a_template_closer_in_the_tail_leaves_the_next_line_as_code() {
        let long = format!("`{}`", "a".repeat(500));
        let out = paint(
            18,
            vec![
                line(&long, "javascript", "context"),
                line("const x = 1;", "javascript", "context"),
            ],
        );
        assert!(
            has_class(&out.lines[1], "hljs-keyword"),
            "{:?}",
            out.lines[1]
        );
    }

    #[test]
    fn a_clipped_unclosed_template_continues_as_a_string() {
        let long = format!("`{}", "a".repeat(500));
        let out = paint(
            19,
            vec![
                line(&long, "javascript", "context"),
                line("const x = 1;", "javascript", "context"),
            ],
        );
        assert!(
            has_class(&out.lines[1], "hljs-string"),
            "{:?}",
            out.lines[1]
        );
        assert!(
            !has_class(&out.lines[1], "hljs-keyword"),
            "{:?}",
            out.lines[1]
        );
    }

    #[test]
    fn a_quote_that_closes_past_the_clip_does_not_continue() {
        let long = format!("const s = \"/* {}\";", "a".repeat(500));
        let out = paint(
            20,
            vec![
                line(&long, "javascript", "context"),
                line("const x = 1;", "javascript", "context"),
            ],
        );
        assert!(
            has_class(&out.lines[1], "hljs-keyword"),
            "{:?}",
            out.lines[1]
        );
        assert!(
            !has_class(&out.lines[1], "hljs-comment"),
            "{:?}",
            out.lines[1]
        );
    }

    #[test]
    fn an_unclosed_comment_in_the_desktop_tail_continues() {
        let body = "a".repeat(200);
        let out = paint(
            26,
            vec![
                lined(&format!("/* {body}"), &body, "javascript", "context"),
                line("const x = 1;", "javascript", "context"),
            ],
        );
        assert!(
            has_class(&out.lines[1], "hljs-comment"),
            "{:?}",
            out.lines[1]
        );
        assert!(
            !has_class(&out.lines[1], "hljs-keyword"),
            "{:?}",
            out.lines[1]
        );
    }

    #[test]
    fn a_tail_after_the_desktop_prefix_closes_a_comment() {
        let body = "a".repeat(200);
        let out = paint(
            23,
            vec![
                lined(
                    &format!("/* {body}"),
                    &format!("{body}*/"),
                    "javascript",
                    "context",
                ),
                line("const x = 1;", "javascript", "context"),
            ],
        );
        assert!(
            has_class(&out.lines[1], "hljs-keyword"),
            "{:?}",
            out.lines[1]
        );
        assert!(
            !has_class(&out.lines[1], "hljs-comment"),
            "{:?}",
            out.lines[1]
        );
    }

    #[test]
    fn a_python_triple_quote_past_the_clip_continues() {
        let open = format!("x = \"\"\"{}", "a".repeat(500));
        let continued = paint(
            24,
            vec![
                line(&open, "python", "context"),
                line("still", "python", "context"),
            ],
        );
        assert!(
            has_class(&continued.lines[1], "hljs-string"),
            "{:?}",
            continued.lines[1]
        );
        let closed = format!("x = \"\"\"{}\"\"\"", "a".repeat(500));
        let done = paint(
            25,
            vec![
                line(&closed, "python", "context"),
                line("x = 1", "python", "context"),
            ],
        );
        assert!(
            !has_class(&done.lines[1], "hljs-string"),
            "{:?}",
            done.lines[1]
        );
    }

    fn has_class(lines: &[HighlightRun], class_name: &str) -> bool {
        lines.iter().any(|run| run.class_name == class_name)
    }

    fn covered<'a>(lines: &[HighlightRun], class_name: &str, text: &'a str) -> Option<&'a str> {
        lines.iter().find_map(|run| {
            (run.class_name == class_name).then(|| {
                let end = run.end.min(text.len());
                &text[run.start.min(end)..end]
            })
        })
    }

    #[test]
    fn markdown_structure_uses_markup_roles() {
        let out = paint(
            31,
            vec![
                line("# Title", "markdown", "context"),
                line("**bold** and `code`", "markdown", "context"),
                line("> quote", "markdown", "context"),
                line("- item", "markdown", "context"),
            ],
        );
        assert!(
            has_class(&out.lines[0], "hljs-section"),
            "{:?}",
            out.lines[0]
        );
        assert!(
            has_class(&out.lines[1], "hljs-strong"),
            "{:?}",
            out.lines[1]
        );
        assert!(has_class(&out.lines[1], "hljs-code"), "{:?}", out.lines[1]);
        assert!(has_class(&out.lines[2], "hljs-quote"), "{:?}", out.lines[2]);
        assert!(
            has_class(&out.lines[3], "hljs-bullet"),
            "{:?}",
            out.lines[3]
        );
    }

    #[test]
    fn a_bundled_file_type_resolves_without_its_own_alias() {
        let toml = paint(32, vec![line("name = \"bayon\"", "toml", "context")]);
        assert!(
            has_class(&toml.lines[0], "hljs-string"),
            "{:?}",
            toml.lines[0]
        );
        let zig = paint(33, vec![line("pub fn main() void {}", "zig", "context")]);
        assert!(
            has_class(&zig.lines[0], "hljs-keyword"),
            "{:?}",
            zig.lines[0]
        );
        let sharp = paint(34, vec![line("public class Foo {}", "csharp", "context")]);
        assert!(
            has_class(&sharp.lines[0], "hljs-keyword"),
            "{:?}",
            sharp.lines[0]
        );
    }

    #[test]
    fn two_viewers_do_not_cancel_each_other() {
        let left = paint(21, vec![line("const a = 1;", "javascript", "context")]);
        let right = paint(22, vec![line("let b = 2;", "javascript", "context")]);
        assert!(!left.cancelled);
        assert!(!right.cancelled);
        assert!(!left.lines[0].is_empty());
        assert!(!right.lines[0].is_empty());
    }
}
