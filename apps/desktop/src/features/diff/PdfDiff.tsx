import { type FileDiff, formatBytes } from '@bayon/core';
import { PaneEmpty } from '@bayon/design-system';
import { FileText } from 'lucide-react';
import { useState } from 'react';

function dataUrl(contents: string): string {
  return `data:application/pdf;base64,${contents}`;
}

function PdfFrame({
  src,
  label,
  frame,
  bytes,
}: {
  src: string;
  label: 'Deleted' | 'Added';
  frame: 'danger' | 'success';
  bytes: number | null;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <figure className="flex h-full min-h-0 flex-col items-center gap-2">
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
      {failed ? (
        <PaneEmpty
          icon={<FileText />}
          title="PDF unavailable"
          description="This viewer could not render the document."
        />
      ) : (
        <iframe
          title={label}
          src={src}
          className="h-full min-h-0 w-full flex-1 rounded-island border border-border-subtle bg-background"
          onError={() => setFailed(true)}
        />
      )}
    </figure>
  );
}

/**
 * Side-by-side PDF preview. WebKit renders PDFs natively inside an iframe, so
 * this has no pixel-comparison modes — a document diff is read, not blended.
 */
export function PdfDiff({ diff }: { diff: FileDiff }) {
  const previousSrc = diff.oldImage ? dataUrl(diff.oldImage) : null;
  const currentSrc = diff.newImage ? dataUrl(diff.newImage) : null;

  if (!previousSrc && !currentSrc) {
    return (
      <PaneEmpty
        icon={<FileText />}
        title="PDF unavailable"
        description="The contents could not be loaded."
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-4">
        {previousSrc ? (
          <PdfFrame label="Deleted" frame="danger" src={previousSrc} bytes={diff.oldBytes} />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted">
            No previous version
          </div>
        )}
        {currentSrc ? (
          <PdfFrame label="Added" frame="success" src={currentSrc} bytes={diff.newBytes} />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted">
            No current version
          </div>
        )}
      </div>
    </div>
  );
}
