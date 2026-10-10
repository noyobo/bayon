import type { CommitInfo } from '@bayon/core';
import { type ReactNode, useEffect, useState } from 'react';
import { whenIdle } from '@/shared/idle';

type TipProps = {
  commit: CommitInfo;
  children: ReactNode;
  refChips?: ReactNode;
  disabled?: boolean;
  side?: 'top' | 'bottom' | 'left' | 'right';
};

type TipFn = (props: TipProps) => ReactNode;

/**
 * Graph rows on the Tip Frame path must not parse CommitHoverCard. Idle prefetch
 * and first pointer-enter load the real tip; until then children paint alone.
 */
export function CommitHoverTip(props: TipProps) {
  const [Tip, setTip] = useState<TipFn | null>(null);

  useEffect(
    () =>
      whenIdle(() => {
        void import('./CommitHoverCard').then((m) => setTip(() => m.CommitHoverTip));
      }),
    [],
  );

  const load = () => {
    if (Tip) return;
    void import('./CommitHoverCard').then((m) => setTip(() => m.CommitHoverTip));
  };

  if (!Tip) {
    return (
      <span className="flex h-full min-w-0 flex-1" onPointerEnter={load}>
        {props.children}
      </span>
    );
  }
  return <Tip {...props} />;
}
