import { create } from 'zustand';

/**
 * Shared ask / settle seam for Promise dialog hosts.
 * Supersedes an in-flight ask with `cancelValue`. Optional focus restore (Confirm).
 */
export function createPromptStore<TPayload extends object, TResult>(
  cancelValue: TResult,
  options?: { restoreFocus?: boolean },
) {
  type Request = TPayload & { resolve: (value: TResult) => void };

  let returnFocus: HTMLElement | null = null;

  return create<{
    request: Request | null;
    ask: (payload: TPayload) => Promise<TResult>;
    settle: (value: TResult) => void;
  }>((set, get) => ({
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
