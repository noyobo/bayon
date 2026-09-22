import { create, type StoreApi, type UseBoundStore } from 'zustand';

type PromptState<TPayload extends object, TResult> = {
  request: (TPayload & { resolve: (value: TResult) => void }) | null;
  ask: (payload: TPayload) => Promise<TResult>;
  settle: (value: TResult) => void;
};

export type PromptStore<TPayload extends object, TResult> = UseBoundStore<
  StoreApi<PromptState<TPayload, TResult>>
>;

/**
 * Shared ask / settle seam for Promise dialog hosts.
 * Supersedes an in-flight ask with `cancelValue`. Optional focus restore (Confirm).
 */
export function createPromptStore<TPayload extends object, TResult>(
  cancelValue: TResult,
  options?: { restoreFocus?: boolean },
): PromptStore<TPayload, TResult> {
  let returnFocus: HTMLElement | null = null;

  return create<PromptState<TPayload, TResult>>((set, get) => ({
    request: null,
    ask: (payload) =>
      new Promise<TResult>((resolve) => {
        if (options?.restoreFocus && !get().request) {
          const active = document.activeElement;
          returnFocus = active instanceof HTMLElement ? active : null;
        }
        get().request?.resolve(cancelValue);
        set({ request: { ...payload, resolve } });
      }),
    settle: (value) => {
      get().request?.resolve(value);
      set({ request: null });
      if (!options?.restoreFocus) return;
      const target = returnFocus;
      returnFocus = null;
      if (target && document.contains(target)) {
        requestAnimationFrame(() => target.focus());
      }
    },
  }));
}

/** Subscribe + dismiss wiring shared by every prompt Host. */
export function usePromptHost<TPayload extends object, TResult>(
  useStore: PromptStore<TPayload, TResult>,
  cancelValue: TResult,
) {
  const request = useStore((s) => s.request);
  const settle = useStore((s) => s.settle);
  return {
    request,
    settle,
    open: request !== null,
    onOpenChange: (open: boolean) => {
      if (!open) settle(cancelValue);
    },
  };
}
