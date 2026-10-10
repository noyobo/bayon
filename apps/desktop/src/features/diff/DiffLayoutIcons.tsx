import type { ReactNode } from 'react';

function LayoutFrame({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect
        x="2"
        y="3"
        width="20"
        height="18"
        rx="3"
        fill="var(--color-surface)"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      {children}
    </svg>
  );
}

export function AutoDiffIcon({ className }: { className?: string }) {
  return (
    <LayoutFrame className={className}>
      <path d="M5 6H18L5 17V6Z" className="fill-diff-layout-del" />
      <path d="M19 7V18H6L19 7Z" className="fill-diff-layout-add" />
    </LayoutFrame>
  );
}

export function InlineDiffIcon({ className }: { className?: string }) {
  return (
    <LayoutFrame className={className}>
      <rect x="5" y="6" width="14" height="5" rx="1" className="fill-diff-layout-del" />
      <rect x="5" y="13" width="14" height="5" rx="1" className="fill-diff-layout-add" />
    </LayoutFrame>
  );
}

export function SplitDiffIcon({ className }: { className?: string }) {
  return (
    <LayoutFrame className={className}>
      <rect x="5" y="6" width="6" height="12" rx="1" className="fill-diff-layout-del" />
      <rect x="13" y="6" width="6" height="12" rx="1" className="fill-diff-layout-add" />
    </LayoutFrame>
  );
}
