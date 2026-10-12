const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export type LogLayer = 'ui' | 'menu' | 'ipc' | 'git' | 'rust' | 'system';
export type LogType =
  | 'key'
  | 'click'
  | 'cmd'
  | 'stdout'
  | 'stderr'
  | 'push'
  | 'lifecycle'
  | 'console'
  | 'perf';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  layer: LogLayer;
  type: LogType;
  level: LogLevel;
  message: string;
  meta?: Record<string, unknown>;
}

let loggerReady: Promise<void> | null = null;
let logCommand: ((entry: LogEntry) => Promise<void>) | null = null;
let fileLoggingEnabled = true;

/** Skip UI→disk writes. Rust `write_log` is still the last gate. */
export function setFileLoggingEnabled(on: boolean): void {
  fileLoggingEnabled = on;
}

const REDACTED = '[REDACTED]';
const MAX_STRING_CHARS = 2048;

/** Exact meta keys (case-insensitive) whose values are never written. */
const SENSITIVE_KEYS = new Set([
  'password',
  'token',
  'secret',
  'authorization',
  'api_key',
  'apikey',
  'key',
  'content',
  'patch',
  'body',
  'diff',
  'hunk',
  'output',
]);

const TOKEN_PREFIX_RE =
  /\b(ghp_|gho_|ghu_|ghs_|ghr_|github_pat_|glpat-|xox[baprs]-)[A-Za-z0-9_.\-\/=]*/gi;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9_.\-\/=]+/gi;
const ASSIGN_RE = /\b(password|token)=[^\s&]*/gi;
const URL_USERINFO_RE = /([a-z][a-z0-9+.-]*:\/\/)[^/@\s]+:[^/@\s]+@/gi;

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEYS.has(key.toLowerCase());
}

function looksLikeAbsolutePath(s: string): boolean {
  if (s.startsWith('/')) return true;
  return /^[a-zA-Z]:[/\\]/.test(s);
}

function repoBasename(path: string): string {
  const trimmed = path.replace(/[/\\]+$/, '');
  const parts = trimmed.split(/[/\\]/);
  return parts[parts.length - 1] || path;
}

function truncateStr(s: string): string {
  if ([...s].length <= MAX_STRING_CHARS) return s;
  return `${[...s].slice(0, MAX_STRING_CHARS).join('')}…`;
}

/** Scrub secrets embedded in free-form strings (messages, nested values). */
export function redactLogString(input: string): string {
  let out = input
    .replace(URL_USERINFO_RE, '$1***@')
    .replace(BEARER_RE, `Bearer ${REDACTED}`)
    .replace(TOKEN_PREFIX_RE, (m) => {
      const prefix =
        m.match(/^(ghp_|gho_|ghu_|ghs_|ghr_|github_pat_|glpat-|xox[baprs]-)/i)?.[1] ?? '';
      return `${prefix}${REDACTED}`;
    })
    .replace(ASSIGN_RE, (_, key: string) => `${key}=${REDACTED}`);
  return truncateStr(out);
}

function redactValue(value: unknown, repoOut: { name?: string }): unknown {
  if (typeof value === 'string') return redactLogString(value);
  if (Array.isArray(value)) return value.map((v) => redactValue(v, repoOut));
  if (value && typeof value === 'object') {
    return redactObject(value as Record<string, unknown>, repoOut);
  }
  return value;
}

function redactObject(
  meta: Record<string, unknown>,
  repoOut: { name?: string },
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (isSensitiveKey(key)) {
      out[key] = REDACTED;
      continue;
    }
    if (key.toLowerCase() === 'path' && typeof value === 'string' && looksLikeAbsolutePath(value)) {
      if (!repoOut.name) repoOut.name = repoBasename(value);
      continue;
    }
    out[key] = redactValue(value, repoOut);
  }
  return out;
}

/** Sanitize meta before IPC / console: exact sensitive keys, path→repo, string scrub. */
export function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return meta;
  const repoOut: { name?: string } = {};
  const cleaned = redactObject(meta, repoOut);
  if (repoOut.name) cleaned.repo = repoOut.name;
  return cleaned;
}

/** Slim IPC audit fields — never includes args payloads (diff, content, tokens). */
export function cmdLogMeta(
  args: Record<string, unknown> | undefined,
  result: { status: 'ok' | 'error'; duration: number; error?: string },
): {
  status: 'ok' | 'error';
  duration: number;
  repo?: string;
  file?: string;
  error?: string;
  oid?: string;
  rev?: string;
  fromOid?: string;
  toOid?: string;
} {
  const meta: {
    status: 'ok' | 'error';
    duration: number;
    repo?: string;
    file?: string;
    error?: string;
    oid?: string;
    rev?: string;
    fromOid?: string;
    toOid?: string;
  } = { status: result.status, duration: result.duration };
  for (const field of ['oid', 'rev', 'fromOid', 'toOid'] as const) {
    const value = args?.[field];
    if (typeof value === 'string' && /^[a-f0-9]{7,40}$/i.test(value)) meta[field] = value;
  }
  if (result.error) meta.error = redactLogString(result.error);
  const path = args?.path;
  if (typeof path === 'string' && looksLikeAbsolutePath(path)) {
    meta.repo = repoBasename(path);
  }
  const file = args?.file;
  if (
    typeof file === 'string' &&
    file.length > 0 &&
    file.length < 512 &&
    !looksLikeAbsolutePath(file)
  ) {
    meta.file = file;
  }
  return meta;
}

function formatMetaAsKV(meta?: Record<string, unknown>): string {
  if (!meta) return '';
  return (
    ' ' +
    Object.entries(meta)
      .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
      .join(' ')
  );
}

async function initLogger() {
  if (!isTauri()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  logCommand = (entry: LogEntry) => invoke('log_write', { entry });
}

/** Tauri invoke rejects `{ code, message }`; `String(error)` is `[object Object]`. */
export function stringifyLogValue(value: unknown): string {
  if (value instanceof Error) return value.message;
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'message' in value) {
    const message = (value as { message: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  try {
    const json = JSON.stringify(value);
    if (json !== undefined) return json;
  } catch {
    // fall through
  }
  return String(value);
}

function formatConsoleArgs(args: unknown[]): string {
  return redactLogString(
    args
      .map((arg) => {
        if (arg instanceof Error)
          return `${arg.name}: ${arg.message}${arg.stack ? `\n${arg.stack}` : ''}`;
        return stringifyLogValue(arg);
      })
      .join(' '),
  );
}

function captureConsole() {
  const origError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    origError(...args);
    void writeLog('ui', 'console', 'error', formatConsoleArgs(args)).catch(() => {});
  };
  window.addEventListener('error', (event) => {
    if (!(event instanceof ErrorEvent) || !event.message) return;
    void writeLog('ui', 'console', 'error', event.message, {
      filename: event.filename,
      line: event.lineno,
      col: event.colno,
      stack: event.error instanceof Error ? event.error.stack : undefined,
    }).catch(() => {});
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message =
      reason instanceof Error ? `${reason.name}: ${reason.message}` : stringifyLogValue(reason);
    void writeLog('ui', 'console', 'error', message, {
      stack: reason instanceof Error ? reason.stack : undefined,
    }).catch(() => {});
  });
}

if (isTauri()) {
  loggerReady = initLogger();
  captureConsole();
}

async function writeLog(
  layer: LogLayer,
  type: LogType,
  level: LogLevel,
  message: string,
  meta?: Record<string, unknown>,
) {
  if (!fileLoggingEnabled) return;
  const entry: LogEntry = {
    layer,
    type,
    level,
    message: redactLogString(message),
    meta: sanitizeMeta(meta),
  };

  if (loggerReady) await loggerReady;
  await logCommand?.(entry);

  if (!isTauri()) {
    // Browser console format: [layer] [type] [level] message key=value
    const formatted = `[${layer}] [${type}] [${level}] ${entry.message}${formatMetaAsKV(entry.meta)}`;
    if (level === 'error') console.error(formatted);
    else if (level === 'warn') console.warn(formatted);
    else console.log(formatted);
  }
}

export const logger = {
  // Keyboard shortcuts and accelerators
  async key(combo: string, handler: string, meta?: Record<string, unknown>) {
    await writeLog('ui', 'key', 'info', `shortcut=${combo} handler=${handler}`, meta);
  },

  // UI clicks on primary actions
  async click(action: string, target: string, meta?: Record<string, unknown>) {
    await writeLog('ui', 'click', 'info', `action=${action} target=${target}`, meta);
  },

  // IPC command outcome only — no args payload / diff / file content.
  async cmd(
    command: string,
    meta: {
      status: 'ok' | 'error';
      duration?: number;
      repo?: string;
      file?: string;
      error?: string;
    },
  ) {
    const level: LogLevel = meta.status === 'error' ? 'error' : 'info';
    await writeLog('ipc', 'cmd', level, `command=${command}`, meta);
  },

  // Push operations (special tracking for issue #4)
  async push(attemptId: number, source: string, meta: Record<string, unknown>) {
    await writeLog('git', 'push', 'info', `attemptId=${attemptId} source=${source}`, meta);
  },

  // Process stream markers (body never logged — redacted at write boundary too)
  async stdout(source: string) {
    await writeLog('git', 'stdout', 'info', `source=${source}`);
  },

  async stderr(source: string) {
    await writeLog('git', 'stderr', 'warn', `source=${source}`);
  },

  // Lifecycle events
  async lifecycle(event: string, meta?: Record<string, unknown>) {
    await writeLog('system', 'lifecycle', 'info', event, meta);
  },

  // Timed spans (terminal spawn, etc.)
  async perf(op: string, meta?: Record<string, unknown>) {
    await writeLog('ui', 'perf', 'info', op, meta);
  },

  // General info
  async info(message: string, meta?: Record<string, unknown>) {
    await writeLog('system', 'lifecycle', 'info', message, meta);
  },

  // Warnings
  async warn(message: string, meta?: Record<string, unknown>) {
    await writeLog('system', 'lifecycle', 'warn', message, meta);
  },

  // Errors
  async error(message: string, meta?: Record<string, unknown>) {
    await writeLog('system', 'lifecycle', 'error', message, meta);
  },
};

export async function openLogsFolder(): Promise<void> {
  if (!isTauri()) {
    alert('Logs folder: browser demo mode (no logs)');
    return;
  }
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('open_logs_folder');
}

export async function openTodayLog(): Promise<void> {
  if (!isTauri()) {
    alert('Today log: browser demo mode (no logs)');
    return;
  }
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('open_today_log');
}
