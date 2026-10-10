//! Content-based syntax sessions. Layout, theme, line numbers and request tokens
//! are not cache identities. Every fresh hunk/language starts an independent stream.

use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;
use std::sync::{mpsc, Arc, Mutex};

use super::{feed, syntax_set, HighlightIn, HighlightOut, HighlightRun, Stream, CHUNK_LINES};

const CHECKPOINT_STRIDE: usize = 32;
const MAX_CACHE_BYTES: usize = 32 * 1024 * 1024;
const MAX_CACHE_ENTRIES: usize = 64;
const MAX_CACHE_LINES: usize = 8192;
const MAX_JOB_HISTORY: usize = 4096;

#[derive(Clone, Default, PartialEq, Eq)]
struct ParseStreams {
    old: Option<Stream>,
    new: Option<Stream>,
    language: String,
}

impl ParseStreams {
    fn advance(&mut self, line: &HighlightIn) -> Vec<HighlightRun> {
        let lang = line.language.as_deref().unwrap_or_default();
        if line.fresh || lang != self.language {
            self.old = None;
            self.new = None;
            self.language = lang.to_owned();
        }
        let set = syntax_set();
        match line.kind.as_str() {
            "deletion" => feed(&mut self.old, set, lang, &line.text, &line.tail),
            "addition" => feed(&mut self.new, set, lang, &line.text, &line.tail),
            _ => {
                let runs = feed(&mut self.new, set, lang, &line.text, &line.tail);
                let _ = feed(&mut self.old, set, lang, &line.text, &line.tail);
                runs
            }
        }
    }
}

#[derive(Clone)]
struct Checkpoint {
    /// State before this line (the end checkpoint is after the final line).
    at: usize,
    streams: ParseStreams,
}

struct CachedSegment {
    input: Vec<HighlightIn>,
    runs: Vec<Vec<HighlightRun>>,
    checkpoints: Vec<Checkpoint>,
}

impl CachedSegment {
    fn accounted_bytes(&self) -> usize {
        self.input.iter().map(|line| std::mem::size_of::<HighlightIn>() +
            line.text.len() + line.tail.len() + line.kind.len() +
            line.language.as_ref().map_or(0, String::len)).sum::<usize>() +
        self.runs.iter().map(|runs| std::mem::size_of::<Vec<HighlightRun>>() +
            runs.iter().map(|run| std::mem::size_of::<HighlightRun>() + run.class_name.len()).sum::<usize>()).sum::<usize>() +
        // ParseState has private heap allocations; reserve a conservative per-checkpoint
        // allowance in addition to counted inputs/runs. Entry and line caps also apply.
        self.checkpoints.len() * 4096
    }
}

struct CacheItem {
    segment: Rc<CachedSegment>,
    touched: u64,
    bytes: usize,
}

#[derive(Default)]
struct SegmentCache {
    entries: Vec<CacheItem>,
    clock: u64,
    bytes: usize,
}

// `fresh` is represented by segment boundaries, not line content. In particular,
// prepending context makes the old first line cease to be a fresh boundary.
fn same_line(a: &HighlightIn, b: &HighlightIn) -> bool {
    a.text == b.text && a.tail == b.tail && a.language == b.language && a.kind == b.kind
}

fn common_prefix(a: &[HighlightIn], b: &[HighlightIn]) -> usize {
    a.iter().zip(b).take_while(|(a, b)| same_line(a, b)).count()
}

fn common_suffix(a: &[HighlightIn], b: &[HighlightIn], prefix: usize) -> usize {
    a.iter()
        .rev()
        .zip(b.iter().rev())
        .take(a.len().min(b.len()) - prefix)
        .take_while(|(a, b)| same_line(a, b))
        .count()
}

impl SegmentCache {
    fn candidate(&mut self, input: &[HighlightIn]) -> Option<Rc<CachedSegment>> {
        let mut best = None;
        let mut best_score = (0, 0);
        for (index, entry) in self.entries.iter().enumerate() {
            let prefix = common_prefix(input, &entry.segment.input);
            if prefix == input.len() && prefix == entry.segment.input.len() {
                best = Some(index);
                break;
            }
            let suffix = common_suffix(input, &entry.segment.input, prefix);
            // Prefer a usable prefix checkpoint; otherwise find matching suffix
            // checkpoints for prepends and edits. Never key only by line text.
            let score = (prefix, suffix);
            if score > best_score {
                best = Some(index);
                best_score = score;
            }
        }
        best.map(|index| {
            self.clock += 1;
            self.entries[index].touched = self.clock;
            Rc::clone(&self.entries[index].segment)
        })
    }

    fn insert(&mut self, segment: CachedSegment) {
        let bytes = segment.accounted_bytes();
        if bytes > MAX_CACHE_BYTES || segment.input.len() > MAX_CACHE_LINES {
            return;
        }
        self.clock += 1;
        self.bytes += bytes;
        self.entries.push(CacheItem {
            segment: Rc::new(segment),
            touched: self.clock,
            bytes,
        });
        while self.entries.len() > MAX_CACHE_ENTRIES || self.bytes > MAX_CACHE_BYTES {
            let oldest = self
                .entries
                .iter()
                .enumerate()
                .min_by_key(|(_, entry)| entry.touched)
                .unwrap()
                .0;
            self.bytes -= self.entries.swap_remove(oldest).bytes;
        }
    }
}

struct Job {
    generation: u64,
    id: u64,
    active: bool,
}

#[derive(Default)]
struct Jobs {
    clock: u64,
    entries: HashMap<u64, Job>,
}

impl Jobs {
    fn start(&mut self, token: u64, generation: u64) -> Option<u64> {
        if self
            .entries
            .get(&token)
            .is_some_and(|job| generation < job.generation)
        {
            return None;
        }
        if self.entries.len() >= MAX_JOB_HISTORY && !self.entries.contains_key(&token) {
            if let Some(oldest) = self
                .entries
                .iter()
                .filter(|(_, job)| !job.active)
                .min_by_key(|(_, job)| job.id)
                .map(|(token, _)| *token)
            {
                self.entries.remove(&oldest);
            }
        }
        self.clock += 1;
        self.entries.insert(
            token,
            Job {
                generation,
                id: self.clock,
                active: true,
            },
        );
        Some(self.clock)
    }
}

#[derive(Default)]
pub(super) struct HighlightEngine {
    cache: RefCell<SegmentCache>,
    jobs: Arc<Mutex<Jobs>>,
}

struct JobLease<'a> {
    engine: &'a HighlightEngine,
    token: u64,
    id: u64,
}

impl JobLease<'_> {
    fn current(&self) -> bool {
        self.engine
            .jobs
            .lock()
            .expect("highlight jobs")
            .entries
            .get(&self.token)
            .is_some_and(|job| job.id == self.id)
    }
}

impl Drop for JobLease<'_> {
    fn drop(&mut self) {
        if let Some(job) = self
            .engine
            .jobs
            .lock()
            .expect("highlight jobs")
            .entries
            .get_mut(&self.token)
        {
            if job.id == self.id {
                job.active = false;
            }
        }
    }
}

impl HighlightEngine {
    #[cfg(test)]
    fn classify(
        &self,
        token: u64,
        generation: u64,
        lines: Vec<HighlightIn>,
        on_chunk: &mut impl FnMut(usize, &[Vec<HighlightRun>]),
    ) -> HighlightOut {
        let id = self
            .jobs
            .lock()
            .expect("highlight jobs")
            .start(token, generation);
        match id {
            Some(id) => self.classify_registered(token, id, lines, on_chunk),
            None => cancelled_output(),
        }
    }

    fn classify_registered(
        &self,
        token: u64,
        id: u64,
        lines: Vec<HighlightIn>,
        on_chunk: &mut impl FnMut(usize, &[Vec<HighlightRun>]),
    ) -> HighlightOut {
        let mut out = HighlightOut {
            lines: Vec::with_capacity(lines.len()),
            cancelled: false,
            parsed_lines: 0,
            reused_lines: 0,
        };
        let job = JobLease {
            engine: self,
            token,
            id,
        };
        let mut emitted = 0;
        let mut from = 0;
        while from < lines.len() {
            let mut to = from + 1;
            while to < lines.len() && !lines[to].fresh && lines[to].language == lines[from].language
            {
                to += 1;
            }
            if !self.segment(&lines[from..to], &job, &mut out, &mut emitted, on_chunk) {
                break;
            }
            from = to;
        }
        if !job.current() {
            out.cancelled = true;
            out.lines.clear();
            return out;
        }
        if emitted < out.lines.len() {
            on_chunk(emitted, &out.lines[emitted..]);
        }
        if !job.current() {
            out.cancelled = true;
            out.lines.clear();
        }
        out
    }

    fn segment(
        &self,
        input: &[HighlightIn],
        job: &JobLease<'_>,
        out: &mut HighlightOut,
        emitted: &mut usize,
        on_chunk: &mut impl FnMut(usize, &[Vec<HighlightRun>]),
    ) -> bool {
        if !job.current() {
            return false;
        }
        let saved = self.cache.borrow_mut().candidate(input);
        let base = out.lines.len();
        let mut streams = ParseStreams::default();
        let mut checkpoints = vec![Checkpoint {
            at: 0,
            streams: streams.clone(),
        }];
        let mut at = 0;
        let mut suffix = 0;
        if let Some(saved) = saved.as_ref() {
            let prefix = common_prefix(input, &saved.input);
            if prefix == input.len() && prefix == saved.input.len() {
                out.lines.extend_from_slice(&saved.runs);
                out.reused_lines += input.len();
                self.emit_ready(job, out, emitted, on_chunk);
                return job.current();
            }
            suffix = common_suffix(input, &saved.input, prefix);
            let checkpoint = saved
                .checkpoints
                .iter()
                .rev()
                .find(|point| point.at <= prefix)
                .unwrap();
            at = checkpoint.at;
            streams = checkpoint.streams.clone();
            checkpoints = saved
                .checkpoints
                .iter()
                .filter(|point| point.at <= at)
                .cloned()
                .collect();
            out.lines.extend_from_slice(&saved.runs[..at]);
            out.reused_lines += at;
            self.emit_ready(job, out, emitted, on_chunk);
        }
        let cacheable = input.len() <= MAX_CACHE_LINES;
        while at < input.len() {
            if !job.current() {
                return false;
            }
            // Reuse a suffix only after BOTH old/new parser, scope and tail states
            // converge at a checkpoint. Equal text alone cannot establish this.
            if let Some(saved) = saved
                .as_ref()
                .filter(|_| suffix > 0 && at >= input.len() - suffix)
            {
                let old_at = saved.input.len() - (input.len() - at);
                if let Some(point) = saved
                    .checkpoints
                    .iter()
                    .find(|point| point.at == old_at && point.streams == streams)
                {
                    out.lines.extend_from_slice(&saved.runs[point.at..]);
                    out.reused_lines += input.len() - at;
                    for point in saved.checkpoints.iter().filter(|point| point.at > old_at) {
                        checkpoints.push(Checkpoint {
                            at: at + point.at - old_at,
                            streams: point.streams.clone(),
                        });
                    }
                    at = input.len();
                    streams = saved.checkpoints.last().unwrap().streams.clone();
                    self.emit_ready(job, out, emitted, on_chunk);
                    break;
                }
            }
            out.lines.push(streams.advance(&input[at]));
            out.parsed_lines += 1;
            at += 1;
            if cacheable && at % CHECKPOINT_STRIDE == 0 {
                checkpoints.push(Checkpoint {
                    at,
                    streams: streams.clone(),
                });
            }
            self.emit_ready(job, out, emitted, on_chunk);
        }
        if cacheable && job.current() {
            if checkpoints.last().unwrap().at != at {
                checkpoints.push(Checkpoint { at, streams });
            }
            self.cache.borrow_mut().insert(CachedSegment {
                input: input.to_vec(),
                runs: out.lines[base..].to_vec(),
                checkpoints,
            });
        }
        job.current()
    }

    fn emit_ready(
        &self,
        job: &JobLease<'_>,
        out: &HighlightOut,
        emitted: &mut usize,
        on_chunk: &mut impl FnMut(usize, &[Vec<HighlightRun>]),
    ) {
        while *emitted + CHUNK_LINES <= out.lines.len() && job.current() {
            on_chunk(*emitted, &out.lines[*emitted..*emitted + CHUNK_LINES]);
            *emitted += CHUNK_LINES;
        }
    }
}

fn cancelled_output() -> HighlightOut {
    HighlightOut {
        lines: Vec::new(),
        cancelled: true,
        parsed_lines: 0,
        reused_lines: 0,
    }
}

type ChunkSink = Box<dyn FnMut(usize, &[Vec<HighlightRun>]) + Send>;

struct Request {
    token: u64,
    id: u64,
    lines: Vec<HighlightIn>,
    on_chunk: ChunkSink,
    reply: mpsc::Sender<Result<HighlightOut, String>>,
}

/// Oniguruma ParseState is !Send. Own it on this thread rather than moving it
/// through spawn_blocking workers or declaring unsafe Send/Sync implementations.
/// Only owned text, result runs and cancellation identities cross threads.
pub(super) struct HighlightWorker {
    sender: mpsc::Sender<Request>,
    jobs: Arc<Mutex<Jobs>>,
}

impl Default for HighlightWorker {
    fn default() -> Self {
        let (sender, receiver) = mpsc::channel::<Request>();
        let jobs = Arc::new(Mutex::new(Jobs::default()));
        let worker_jobs = Arc::clone(&jobs);
        std::thread::Builder::new()
            .name("syntax-highlight".into())
            .spawn(move || {
                let engine = HighlightEngine {
                    cache: RefCell::default(),
                    jobs: worker_jobs,
                };
                for mut request in receiver {
                    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                        engine.classify_registered(
                            request.token,
                            request.id,
                            request.lines,
                            &mut request.on_chunk,
                        )
                    }))
                    .map_err(|_| "syntax highlight worker panicked".to_string());
                    let _ = request.reply.send(result);
                }
            })
            .expect("start syntax highlight worker");
        Self { sender, jobs }
    }
}

impl HighlightWorker {
    pub(super) fn classify(
        &self,
        token: u64,
        generation: u64,
        lines: Vec<HighlightIn>,
        on_chunk: impl FnMut(usize, &[Vec<HighlightRun>]) + Send + 'static,
    ) -> HighlightOut {
        // Register before enqueueing: an obsolete queued or running request sees
        // cancellation immediately, even while the worker processes another view.
        let id = self
            .jobs
            .lock()
            .expect("highlight jobs")
            .start(token, generation);
        let Some(id) = id else {
            return cancelled_output();
        };
        let (reply, receiver) = mpsc::channel();
        self.sender
            .send(Request {
                token,
                id,
                lines,
                on_chunk: Box::new(on_chunk),
                reply,
            })
            .expect("syntax highlight worker available");
        receiver
            .recv()
            .expect("syntax highlight worker response")
            .expect("syntax highlight request succeeded")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lines(count: usize) -> Vec<HighlightIn> {
        (0..count)
            .map(|i| HighlightIn {
                text: format!("const line{i} = \"🧩\";"),
                language: Some("javascript".into()),
                kind: "context".into(),
                fresh: i == 0,
                tail: String::new(),
            })
            .collect()
    }

    fn paint(engine: &HighlightEngine, input: Vec<HighlightIn>) -> HighlightOut {
        engine.classify(1, 1, input, &mut |_, _| {})
    }

    fn assert_matches_cold(out: &HighlightOut, input: Vec<HighlightIn>) {
        assert!(!out.cancelled);
        assert_eq!(out.lines, paint(&HighlightEngine::default(), input).lines);
    }

    #[test]
    fn identical_content_reuses_all_lines_across_request_tokens() {
        let engine = HighlightEngine::default();
        let input = lines(96);
        assert_eq!(paint(&engine, input.clone()).parsed_lines, 96);
        let warm = engine.classify(2, 1, input.clone(), &mut |_, _| {});
        assert_eq!((warm.parsed_lines, warm.reused_lines), (0, 96));
        assert_matches_cold(&warm, input);
    }

    #[test]
    fn expanding_down_only_parses_appended_context() {
        let engine = HighlightEngine::default();
        let mut input = lines(97); // The final checkpoint need not align to the stride.
        paint(&engine, input.clone());
        input.extend(lines(20).into_iter().map(|mut line| {
            line.fresh = false;
            line
        }));
        let expanded = paint(&engine, input.clone());
        assert_eq!((expanded.parsed_lines, expanded.reused_lines), (20, 97));
        assert_matches_cold(&expanded, input);
    }

    #[test]
    fn expanding_up_reuses_the_suffix_only_after_state_converges() {
        let engine = HighlightEngine::default();
        let mut original = lines(96);
        paint(&engine, original.clone());
        original[0].fresh = false;
        let mut input = lines(1);
        input.extend(original);
        let expanded = paint(&engine, input.clone());
        assert!(expanded.parsed_lines <= CHECKPOINT_STRIDE + 1);
        assert!(expanded.reused_lines >= 64);
        assert_matches_cold(&expanded, input);
    }

    #[test]
    fn an_edit_restarts_at_the_preceding_checkpoint_and_converges() {
        let engine = HighlightEngine::default();
        let mut input = lines(128);
        paint(&engine, input.clone());
        input[40].text = "let changed = 7;".into();
        let edited = paint(&engine, input.clone());
        assert_eq!((edited.parsed_lines, edited.reused_lines), (32, 96));
        assert_matches_cold(&edited, input);
    }

    #[test]
    fn prepended_open_comment_invalidates_matching_text_and_parser_state() {
        let engine = HighlightEngine::default();
        let mut original = lines(96);
        paint(&engine, original.clone());
        original[0].fresh = false;
        let mut input = lines(1);
        input[0].text = "/* unclosed".into();
        input.extend(original);
        let expanded = paint(&engine, input.clone());
        assert_eq!((expanded.parsed_lines, expanded.reused_lines), (97, 0));
        assert_matches_cold(&expanded, input);
    }

    #[test]
    fn old_and_new_streams_and_long_line_tail_are_part_of_checkpoints() {
        let engine = HighlightEngine::default();
        let mut input = lines(96);
        input[2].kind = "deletion".into();
        input[2].text = "/* old open".into();
        input[3].kind = "addition".into();
        paint(&engine, input.clone());
        input[40].text = "x".repeat(240);
        input[40].tail = " /* new open".into();
        let edited = paint(&engine, input.clone());
        assert_eq!(edited.reused_lines, 32);
        assert_matches_cold(&edited, input);
    }

    #[test]
    fn separate_hunks_and_embedded_languages_never_share_parser_state() {
        let engine = HighlightEngine::default();
        let mut input = lines(96);
        input[0].text = "/* open in previous hunk".into();
        input[32].fresh = true;
        for line in &mut input[64..] {
            line.language = Some("css".into());
            line.text = "a { color: red; }".into();
        }
        paint(&engine, input.clone());
        let warm = paint(&engine, input.clone());
        assert_eq!((warm.parsed_lines, warm.reused_lines), (0, 96));
        assert_matches_cold(&warm, input);
    }

    #[test]
    fn cached_chunks_still_cover_every_index_once() {
        let engine = HighlightEngine::default();
        let input = lines(97);
        paint(&engine, input.clone());
        let mut assembled = Vec::new();
        let warm = engine.classify(1, 1, input, &mut |from, runs| {
            assert_eq!(from, assembled.len());
            assembled.extend_from_slice(runs);
        });
        assert_eq!(assembled, warm.lines);
    }

    #[test]
    fn cancelled_work_does_not_publish_a_partial_cache_entry() {
        let engine = HighlightEngine::default();
        let input = lines(96);
        let mut replacement = lines(10);
        replacement[0].text = "let replacement = 2;".into();
        let out = engine.classify(1, 1, input, &mut |_, _| {
            let current = engine.classify(1, 2, replacement.clone(), &mut |_, _| {});
            assert!(!current.cancelled);
        });
        assert!(out.cancelled);
        assert!(out.lines.is_empty());
        assert_eq!(engine.cache.borrow().entries.len(), 1);
        assert!(engine.classify(1, 1, replacement, &mut |_, _| {}).cancelled);
    }

    #[test]
    fn cache_evicts_old_entries_and_rejects_oversized_input() {
        let engine = HighlightEngine::default();
        for i in 0..MAX_CACHE_ENTRIES + 5 {
            let mut input = lines(1);
            input[0].text = format!("const unique{i} = 1;");
            paint(&engine, input);
        }
        assert_eq!(engine.cache.borrow().entries.len(), MAX_CACHE_ENTRIES);
        assert!(engine.cache.borrow().bytes <= MAX_CACHE_BYTES);
        let cache = SegmentCache::default();
        let engine = HighlightEngine {
            cache: RefCell::new(cache),
            ..Default::default()
        };
        let input = vec![
            HighlightIn {
                text: String::new(),
                language: None,
                kind: "context".into(),
                fresh: false,
                tail: String::new()
            };
            MAX_CACHE_LINES + 1
        ];
        paint(&engine, input);
        assert!(engine.cache.borrow().entries.is_empty());
    }

    #[test]
    fn finished_job_history_is_bounded_and_active_jobs_are_not_evicted() {
        let mut jobs = Jobs::default();
        for token in 0..MAX_JOB_HISTORY as u64 + 10 {
            jobs.start(token, 1);
            jobs.entries.get_mut(&token).unwrap().active = token == 0;
        }
        assert_eq!(jobs.entries.len(), MAX_JOB_HISTORY);
        assert!(jobs.entries.contains_key(&0));
        assert!(jobs.start(0, 0).is_none());
    }

    #[test]
    #[ignore = "one-shot diagnostic timing; run with --ignored --nocapture"]
    fn benchmark_cold_warm_and_expand() {
        let engine = HighlightEngine::default();
        let input = lines(2000);
        let start = std::time::Instant::now();
        let cold = paint(&engine, input.clone());
        let cold_time = start.elapsed();
        let start = std::time::Instant::now();
        let warm = paint(&engine, input.clone());
        let warm_time = start.elapsed();
        let mut expanded = input;
        expanded.extend(lines(20).into_iter().map(|mut line| {
            line.fresh = false;
            line
        }));
        let start = std::time::Instant::now();
        let down = paint(&engine, expanded);
        println!("cold={cold_time:?} parsed={} warm={warm_time:?} parsed={} expand={:?} parsed={} reused={}", cold.parsed_lines, warm.parsed_lines, start.elapsed(), down.parsed_lines, down.reused_lines);
        assert_eq!(warm.parsed_lines, 0);
        assert_eq!(down.parsed_lines, 20);
    }
    #[test]
    #[ignore = "real fixture diagnostic timing; run with --ignored --nocapture"]
    fn benchmark_minified_fixture() {
        let source = include_str!("../../../../public/demo/yarn-4.12.0.js");
        let input: Vec<HighlightIn> = source
            .lines()
            .enumerate()
            .map(|(index, line)| {
                let chars: Vec<char> = line.chars().collect();
                HighlightIn {
                    text: chars.iter().take(240).collect(),
                    tail: if chars.len() <= 5000 {
                        chars.iter().skip(240).collect()
                    } else {
                        String::new()
                    },
                    language: Some("javascript".into()),
                    kind: "context".into(),
                    fresh: index == 0,
                }
            })
            .collect();
        let engine = HighlightEngine::default();
        let start = std::time::Instant::now();
        let cold = paint(&engine, input.clone());
        let cold_time = start.elapsed();
        let start = std::time::Instant::now();
        let warm = paint(&engine, input.clone());
        println!(
            "yarn cold={cold_time:?} parsed={} warm={:?} parsed={} reused={}",
            cold.parsed_lines,
            start.elapsed(),
            warm.parsed_lines,
            warm.reused_lines
        );
        assert_eq!(warm.lines, cold.lines);
        assert_eq!(warm.parsed_lines, 0);
        assert_eq!(warm.reused_lines, input.len());
    }
}
