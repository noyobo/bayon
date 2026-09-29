//! Batch TextMate classify. The UI thread only slices these runs.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};

use serde::{Deserialize, Serialize};
use syntect::parsing::{ParseState, Scope, ScopeStack, ScopeStackOp, SyntaxReference, SyntaxSet};

static JOB: AtomicU64 = AtomicU64::new(0);

fn latest_jobs() -> &'static Mutex<HashMap<u64, u64>> {
    static MAP: OnceLock<Mutex<HashMap<u64, u64>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Safety cap for one slice. The file batch only sends the first screen; a horizontal
/// pan sends the visible window, which can be wider than that screen.
const MAX_HIGHLIGHT_CHARS: usize = 480;
/// ponytail: a minified line can be a token per character. Past this the tail paints plain.
const MAX_RUNS: usize = 400;
const CHUNK_LINES: usize = 24;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HighlightIn {
    pub text: String,
    pub language: Option<String>,
    pub kind: String,
    /// This slice is not a continuation of the previous line. Horizontal windows set it.
    #[serde(default)]
    pub fresh: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HighlightRun {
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
}

struct Stream {
    lang: String,
    parse: ParseState,
    stack: ScopeStack,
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
    SET.get_or_init(two_face::syntax::extra_newlines)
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
    })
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

fn still_current(token: u64, job: u64) -> bool {
    latest_jobs()
        .lock()
        .expect("highlight jobs")
        .get(&token)
        .copied()
        == Some(job)
}

/// Parse `text` and carry block-comment state. Runs cover the line without a trailing newline.
/// ponytail: only the first 480 chars of a slice are parsed. A clipped line drops comment
/// state so a minified line cannot paint the rest of the file as one string.
fn feed(stream: &mut Option<Stream>, set: &SyntaxSet, lang: &str, text: &str) -> Vec<HighlightRun> {
    ensure(stream, set, lang);
    if stream.is_none() {
        return Vec::new();
    }
    let (text, truncated) = clip_text(text);
    let mut owned = String::new();
    let line: &str = if text.ends_with('\n') {
        text
    } else {
        owned.push_str(text);
        owned.push('\n');
        &owned
    };
    let current = stream.as_mut().expect("stream");
    let ops = match current.parse.parse_line(line, set) {
        Ok(ops) => ops,
        Err(_) => return Vec::new(),
    };
    let runs = take_runs(text, &ops, &mut current.stack);
    if truncated {
        *stream = open_stream(set, lang);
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
        char_pos += text[byte_pos..next_byte].chars().count();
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

/// Classify `lines` in order. A newer call with the same `token` stops this one between lines.
/// `on_chunk` fires every [`CHUNK_LINES`] so the first screen can paint before the file ends.
pub fn highlight_lines(
    token: u64,
    lines: Vec<HighlightIn>,
    mut on_chunk: impl FnMut(usize, &[Vec<HighlightRun>]),
) -> HighlightOut {
    let job = JOB.fetch_add(1, Ordering::SeqCst) + 1;
    latest_jobs()
        .lock()
        .expect("highlight jobs")
        .insert(token, job);
    let set = syntax_set();
    let mut old: Option<Stream> = None;
    let mut new_side: Option<Stream> = None;
    let mut prev_lang = String::new();
    let mut out = Vec::with_capacity(lines.len());
    for line in lines {
        if !still_current(token, job) {
            return HighlightOut {
                lines: Vec::new(),
                cancelled: true,
            };
        }
        let lang = line.language.unwrap_or_default();
        if line.fresh || lang != prev_lang {
            old = None;
            new_side = None;
        }
        if lang != prev_lang {
            prev_lang.clone_from(&lang);
        }
        let runs = match line.kind.as_str() {
            "deletion" => feed(&mut old, set, &lang, &line.text),
            "addition" => feed(&mut new_side, set, &lang, &line.text),
            _ => {
                let runs = feed(&mut new_side, set, &lang, &line.text);
                let _ = feed(&mut old, set, &lang, &line.text);
                runs
            }
        };
        out.push(runs);
        if out.len() % CHUNK_LINES == 0 {
            let from = out.len() - CHUNK_LINES;
            on_chunk(from, &out[from..]);
        }
    }
    let rest = out.len() % CHUNK_LINES;
    if rest != 0 && still_current(token, job) {
        let from = out.len() - rest;
        on_chunk(from, &out[from..]);
    }
    HighlightOut {
        lines: out,
        cancelled: false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(text: &str, language: &str, kind: &str) -> HighlightIn {
        HighlightIn {
            text: text.to_string(),
            language: Some(language.to_string()),
            kind: kind.to_string(),
            fresh: false,
        }
    }

    fn paint(token: u64, lines: Vec<HighlightIn>) -> HighlightOut {
        highlight_lines(token, lines, |_, _| {})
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
    fn a_clipped_line_does_not_paint_the_next_line_as_a_comment() {
        let long = format!("/* {}", "a".repeat(500));
        let out = paint(
            15,
            vec![
                line(&long, "javascript", "context"),
                line("const x = 1;", "javascript", "context"),
            ],
        );
        assert!(out.lines[1]
            .iter()
            .any(|run| run.class_name == "hljs-keyword"));
    }

    fn has_class(lines: &[HighlightRun], class_name: &str) -> bool {
        lines.iter().any(|run| run.class_name == class_name)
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
