import { type DeleteReportSkip, deleteReportText, deleteReportTitle } from '@bayon/core';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@bayon/design-system';
import { AlertTriangle } from 'lucide-react';
import { type ReactNode, useRef } from 'react';
import { copyToClipboard } from '@/shared/opFeedback';
import { createPromptStore, usePromptHost } from './createPromptStore';

export interface DeleteResultOptions {
  deleted: string[];
  skipped: DeleteReportSkip[];
}

const useDeleteResultStore = createPromptStore<DeleteResultOptions, void>(undefined, {
  restoreFocus: true,
});

/** Batch delete report. Shown only when at least one branch was skipped. */
export function showDeleteResult(options: DeleteResultOptions): Promise<void> {
  return useDeleteResultStore.getState().ask(options);
}

function DeletedList({ names }: { names: string[] }) {
  return (
    <ul className="rounded-shape border border-border-subtle bg-surface-raised py-1">
      {names.map((name) => (
        <li key={name} className="px-2.5 py-1.5 font-mono text-xs leading-relaxed text-muted">
          {name}
        </li>
      ))}
    </ul>
  );
}

function SkippedList({ rows }: { rows: DeleteReportSkip[] }) {
  return (
    <ul className="rounded-shape border border-border-subtle bg-surface-raised py-1">
      {rows.map((row) => (
        <li key={row.name} className="flex flex-col gap-1 px-2.5 py-1.5 leading-relaxed">
          <span className="font-mono text-xs text-foreground">{row.name}</span>
          <span className="text-xs text-danger">{row.reason}</span>
          {row.details && row.details !== row.reason ? (
            <details className="text-xs text-muted">
              <summary className="cursor-pointer select-none">Server response</summary>
              <pre className="mt-1 max-h-32 select-text overflow-auto whitespace-pre-wrap break-words font-mono">
                {row.details}
              </pre>
            </details>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-field">
      <p className="text-xs font-semibold uppercase tracking-wide text-faint">{label}</p>
      {children}
    </section>
  );
}

export function DeleteResultHost() {
  const { request, settle, open, onOpenChange } = usePromptHost(useDeleteResultStore, undefined);
  const closeRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          closeRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-danger" />
            {deleteReportTitle(request?.deleted.length ?? 0, request?.skipped.length ?? 0)}
          </DialogTitle>
          <DialogDescription>
            Skipped branches are unchanged, both locally and on the remote.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="flex max-h-64 flex-col gap-dialog-gap overflow-y-auto">
            {request && request.deleted.length > 0 && (
              <Section label={`Deleted ${request.deleted.length}`}>
                <DeletedList names={request.deleted} />
              </Section>
            )}
            {request && request.skipped.length > 0 && (
              <Section label={`Skipped ${request.skipped.length}`}>
                <SkippedList rows={request.skipped} />
              </Section>
            )}
          </div>
        </DialogBody>
        <DialogFooter className="flex-wrap">
          <Button
            variant="ghost"
            onClick={() => {
              if (request)
                void copyToClipboard(
                  deleteReportText(request.deleted, request.skipped),
                  'Copied delete report',
                );
            }}
          >
            Copy details
          </Button>
          <Button ref={closeRef} onClick={() => settle()}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
