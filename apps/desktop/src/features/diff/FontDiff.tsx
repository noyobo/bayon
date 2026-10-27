import { type FileDiff, formatBytes } from '@bayon/core';
import { PaneEmpty } from '@bayon/design-system';
import { Type } from 'lucide-react';
import { useEffect, useState } from 'react';

const SAMPLE = 'The quick brown fox jumps over the lazy dog 0123456789';

const MIME: Record<string, string> = {
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
};

function fontMime(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  return MIME[ext] ?? 'font/ttf';
}

function useFontFace(contents: string | null, path: string): string | null {
  const [family, setFamily] = useState<string | null>(null);
  useEffect(() => {
    if (!contents) {
      setFamily(null);
      return;
    }
    if (typeof FontFace === 'undefined') {
      setFamily(null);
      return;
    }
    let cancelled = false;
    const name = `bayon-font-${Math.random().toString(36).slice(2)}`;
    const font = new FontFace(name, `url(data:${fontMime(path)};base64,${contents})`);
    void font
      .load()
      .then((loaded) => {
        if (cancelled) return;
        document.fonts.add(loaded);
        setFamily(name);
      })
      .catch(() => {
        if (!cancelled) setFamily(null);
      });
    return () => {
      cancelled = true;
      if (family) {
        try {
          document.fonts.delete(font);
        } catch {
          // The face may not have been added yet.
        }
      }
    };
    // `family` is intentionally excluded: re-running on family change would
    // reload the face it just added. Path and contents are the real inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contents, path]);
  return family;
}

function GlyphSample({
  label,
  frame,
  family,
  bytes,
}: {
  label: 'Deleted' | 'Added';
  frame: 'danger' | 'success';
  family: string | null;
  bytes: number | null;
}) {
  return (
    <figure className="flex h-full min-h-0 flex-col items-center gap-3">
      <figcaption
        className={`shrink-0 text-xs font-semibold ${
          frame === 'danger' ? 'text-danger' : 'text-success'
        }`}
      >
        {label}
        {bytes != null && (
          <span className="ml-2 font-normal tabular-nums text-muted">{formatBytes(bytes)}</span>
        )}
      </figcaption>
      <div className="flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden rounded-island border border-border-subtle bg-background p-4">
        {family ? (
          <p
            className="break-words text-center text-xl leading-relaxed"
            style={{ fontFamily: family }}
          >
            {SAMPLE}
          </p>
        ) : (
          <PaneEmpty
            icon={<Type />}
            title="Font unavailable"
            description="This font could not be loaded for a preview."
          />
        )}
      </div>
    </figure>
  );
}

/**
 * Side-by-side glyph samples. A font has no pixels of its own — what matters is
 * how it shapes text — so the two versions render the same sample string and sit
 * next to each other for comparison.
 */
export function FontDiff({ diff }: { diff: FileDiff }) {
  const previousFamily = useFontFace(diff.oldImage, diff.oldPath ?? diff.path);
  const currentFamily = useFontFace(diff.newImage, diff.path);

  if (!diff.oldImage && !diff.newImage) {
    return (
      <PaneEmpty
        icon={<Type />}
        title="Font unavailable"
        description="The contents could not be loaded."
      />
    );
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-2 gap-4 p-4">
      {diff.oldImage ? (
        <GlyphSample label="Deleted" frame="danger" family={previousFamily} bytes={diff.oldBytes} />
      ) : (
        <div className="flex h-full items-center justify-center text-xs text-muted">
          No previous version
        </div>
      )}
      {diff.newImage ? (
        <GlyphSample label="Added" frame="success" family={currentFamily} bytes={diff.newBytes} />
      ) : (
        <div className="flex h-full items-center justify-center text-xs text-muted">
          No current version
        </div>
      )}
    </div>
  );
}
