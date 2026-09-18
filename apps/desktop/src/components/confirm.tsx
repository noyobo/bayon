import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@angkorgit/design-system';
import { AlertTriangle } from 'lucide-react';
import { useRef } from 'react';
import { create } from 'zustand';

export type ConfirmListItem = string | { name: string; meta?: string };

export interface ConfirmOptions {
  title: string;
  description: string;
  path?: string;
  list?: ConfirmListItem[];
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  hideCancel?: boolean;
}

interface ConfirmState {
  request: (ConfirmOptions & { resolve: (value: boolean) => void }) | null;
  ask: (options: ConfirmOptions) => Promise<boolean>;
  settle: (value: boolean) => void;
}

let confirmReturnFocus: HTMLElement | null = null;

const useConfirmStore = create<ConfirmState>((set, get) => ({
  request: null,
  ask: (options) =>
    new Promise<boolean>((resolve) => {
      if (!get().request) {
        const active = document.activeElement;
        confirmReturnFocus = active instanceof HTMLElement ? active : null;
      }
      get().request?.resolve(false);
      set({ request: { ...options, resolve } });
    }),
  settle: (value) => {
    get().request?.resolve(value);
    set({ request: null });
    const target = confirmReturnFocus;
    confirmReturnFocus = null;
    if (target && document.contains(target)) {
      requestAnimationFrame(() => target.focus());
    }
  },
}));

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return useConfirmStore.getState().ask(options);
}

function PathBlock({ path }: { path: string }) {
  const segments = path.split('/');
  const name = segments.pop() ?? path;
  return (
    <p className="mt-1 max-h-32 select-text overflow-y-auto rounded-md border border-border-subtle bg-surface-raised px-2 py-1.5 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">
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
    <ul className="mt-2 max-h-48 select-text overflow-y-auto rounded-md border border-border-subtle bg-surface-raised py-1">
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
  const { request, settle } = useConfirmStore();
  const confirmRef = useRef<HTMLButtonElement>(null);
  const hasList = Boolean(request?.list && request.list.length > 0);
  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && settle(false)}>
      <DialogContent
        className={hasList ? 'max-w-md' : 'max-w-sm'}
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
          {request?.path && <PathBlock path={request.path} />}
          {hasList && request?.list && <ConfirmList items={request.list} />}
        </DialogHeader>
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
