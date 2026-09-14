/** Human file size for the Diff path bar. Base 1024. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${compact(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${compact(bytes / (1024 * 1024))} MB`;
  return `${compact(bytes / (1024 * 1024 * 1024))} GB`;
}

function compact(n: number): string {
  if (n < 10) return n.toFixed(1).replace(/\.0$/, '');
  return String(Math.round(n));
}

/** Path-bar label: single size, or `old → new` when both sides differ. */
export function formatByteChange(oldBytes: number | null, newBytes: number | null): string | null {
  if (oldBytes == null && newBytes == null) return null;
  if (oldBytes == null) return formatBytes(newBytes!);
  if (newBytes == null) return formatBytes(oldBytes);
  if (oldBytes === newBytes) return formatBytes(newBytes);
  return `${formatBytes(oldBytes)} → ${formatBytes(newBytes)}`;
}

/** Exact-byte tooltip for the size label. */
export function formatByteChangeTitle(
  oldBytes: number | null,
  newBytes: number | null,
): string | null {
  if (oldBytes == null && newBytes == null) return null;
  if (oldBytes == null) return `${newBytes} bytes`;
  if (newBytes == null) return `${oldBytes} bytes`;
  if (oldBytes === newBytes) return `${newBytes} bytes`;
  return `${oldBytes} → ${newBytes} bytes`;
}

/** Path-bar color: grew → warning, shrank → success, deleted → danger. */
export type ByteChangeTone = 'muted' | 'danger' | 'success' | 'warning';

export function byteChangeTone(oldBytes: number | null, newBytes: number | null): ByteChangeTone {
  if (oldBytes != null && newBytes == null) return 'danger';
  if (oldBytes != null && newBytes != null) {
    if (newBytes > oldBytes) return 'warning';
    if (newBytes < oldBytes) return 'success';
  }
  return 'muted';
}
