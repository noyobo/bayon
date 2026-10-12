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
import { useRef } from 'react';
import { createPromptStore, usePromptHost } from './createPromptStore';

export type ConfirmListItem = string | { name: string; meta?: string };

export interface ConfirmOptions {
  title: string;
  description: string;
  path?: string;
  details?: string;
  list?: ConfirmListItem[];
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  hideCancel?: boolean;
}

const useConfirmStore = createPromptStore<ConfirmOptions, boolean>(false, { restoreFocus: true });

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return useConfirmStore.getState().ask(options);
}

function PathBlock({ path }: { path: string }) {
  const segments = path.split('/');
  const name = segments.pop() ?? path;
  return (
    <p className="mt-1 max-h-32 select-text overflow-y-auto rounded-shape border border-border-subtle bg-surface-raised px-2 py-1.5 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">
      {segments.map((segment, index) => (
        <span key={index} className="text-muted">
          {segment}/<wbr />
        </span>
      ))}
      <span className="text-foreground">{name}</span>
    </p>
  );
}

function listItemName(item: ConfirmListItem): string {
  return typeof item === 'string' ? item : item.name;
}

function listItemMeta(item: ConfirmListItem): string | undefined {
  return typeof item === 'string' ? undefined : item.meta;
}

function ConfirmList({ items }: { items: ConfirmListItem[] }) {
  return (
    <ul className="mt-2 max-h-48 select-text overflow-y-auto rounded-shape border border-border-subtle bg-surface-raised py-1">
      {items.map((item) => {
        const name = listItemName(item);
        const meta = listItemMeta(item);
        return (
          <li
            key={name}
            className="flex items-baseline gap-3 px-2.5 py-1.5 text-xs leading-relaxed"
          >
            <span className="min-w-0 flex-1 truncate font-mono text-foreground [overflow-wrap:anywhere]">
              {name}
            </span>
            {meta && (
              <span className="shrink-0 tabular-nums text-[10px] text-faint" title={meta}>
                {meta}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ConfirmHost() {
  const { request, settle, open, onOpenChange } = usePromptHost(useConfirmStore, false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const hasList = Boolean(request?.list && request.list.length > 0);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={hasList ? undefined : 'max-w-dialog-sm'}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          confirmRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {request?.destructive && <AlertTriangle className="size-4 shrink-0 text-danger" />}
            {request?.title}
          </DialogTitle>
          <DialogDescription>{request?.description}</DialogDescription>
        </DialogHeader>
        {(request?.path || request?.details || hasList) && (
          <DialogBody>
            {request?.path && <PathBlock path={request.path} />}
            {request?.details && (
              <section aria-label="Technical details" className="flex flex-col gap-field">
                <p className="text-xs text-muted">Technical details</p>
                <pre className="max-h-48 select-text overflow-auto whitespace-pre-wrap break-words rounded-island border border-border-subtle bg-surface-raised p-panel font-mono text-xs">
                  {request.details}
                </pre>
              </section>
            )}
            {hasList && request?.list && <ConfirmList items={request.list} />}
          </DialogBody>
        )}
        <DialogFooter className="flex-wrap">
          {!request?.hideCancel && (
            <Button variant="ghost" onClick={() => settle(false)}>
              {request?.cancelLabel ?? 'Cancel'}
            </Button>
          )}
          <Button
            ref={confirmRef}
            variant={request?.destructive ? 'danger' : 'default'}
            className="min-w-0 max-w-full"
            onClick={() => settle(true)}
          >
            <span className="min-w-0 truncate">{request?.confirmLabel ?? 'Confirm'}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
