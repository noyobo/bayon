import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Spinner,
} from '@bayon/design-system';
import { CircleCheck, CircleX } from 'lucide-react';
import { create } from 'zustand';

export type DeleteProgressRowState = 'pending' | 'done' | 'failed';

interface DeleteProgressRow {
  name: string;
  state: DeleteProgressRowState;
}

interface DeleteProgressRequest {
  title: string;
  description: string;
  rows: DeleteProgressRow[];
}

interface DeleteProgressState {
  request: DeleteProgressRequest | null;
  start: (title: string, description: string, names: string[]) => void;
  mark: (name: string, state: DeleteProgressRowState) => void;
  stop: () => void;
}

const useDeleteProgressStore = create<DeleteProgressState>((set) => ({
  request: null,
  start: (title, description, names) =>
    set({
      request: {
        title,
        description,
        rows: names.map((name) => ({ name, state: 'pending' })),
      },
    }),
  mark: (name, state) =>
    set((previous) =>
      previous.request
        ? {
            request: {
              ...previous.request,
              rows: previous.request.rows.map((row) =>
                row.name === name ? { ...row, state } : row,
              ),
            },
          }
        : previous,
    ),
  stop: () => set({ request: null }),
}));

export interface DeleteProgressRun {
  mark: (name: string, state: DeleteProgressRowState) => void;
  stop: () => void;
}

const IDLE_RUN: DeleteProgressRun = { mark: () => undefined, stop: () => undefined };

/**
 * Blocking progress for a batch branch delete. A single branch is fast enough
 * that a dialog would only flash, so it stays on the plain path.
 */
export function startDeleteProgress(
  title: string,
  description: string,
  names: string[],
): DeleteProgressRun {
  if (names.length < 2) return IDLE_RUN;
  const store = useDeleteProgressStore.getState();
  store.start(title, description, names);
  return {
    mark: (name, state) => useDeleteProgressStore.getState().mark(name, state),
    stop: () => useDeleteProgressStore.getState().stop(),
  };
}

function RowMark({ state }: { state: DeleteProgressRowState }) {
  if (state === 'done') return <CircleCheck className="size-4 shrink-0 text-success" />;
  if (state === 'failed') return <CircleX className="size-4 shrink-0 text-danger" />;
  return <Spinner className="size-4 shrink-0" />;
}

function stateLabel(state: DeleteProgressRowState): string {
  if (state === 'done') return 'deleted';
  if (state === 'failed') return 'skipped';
  return 'pending';
}

export function DeleteProgressHost() {
  const request = useDeleteProgressStore((s) => s.request);
  const total = request?.rows.length ?? 0;
  const settled = request?.rows.filter((row) => row.state !== 'pending').length ?? 0;

  return (
    <Dialog open={request !== null}>
      <DialogContent
        className="max-w-dialog-sm"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <div className="flex flex-col gap-dialog-gap">
          <DialogTitle>{request?.title}</DialogTitle>
          <DialogDescription>{request?.description}</DialogDescription>
        </div>
        <p className="sr-only" role="status">
          {settled} of {total} branches processed
        </p>
        <ul className="max-h-64 overflow-y-auto rounded-shape border border-border-subtle bg-surface-raised py-1">
          {(request?.rows ?? []).map((row) => (
            <li
              key={row.name}
              className="flex items-center gap-dialog-gap px-2.5 py-1.5 text-xs leading-relaxed"
            >
              <RowMark state={row.state} />
              <span className="min-w-0 flex-1 truncate font-mono text-foreground">{row.name}</span>
              <span className="sr-only">{stateLabel(row.state)}</span>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-end text-xs tabular-nums text-faint">
          {settled}/{total}
        </div>
      </DialogContent>
    </Dialog>
  );
}
