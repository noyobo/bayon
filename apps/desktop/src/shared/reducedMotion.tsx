import { MotionConfig } from 'framer-motion';
import type { ReactNode } from 'react';
import { useSettings } from '@/features/settings/store';

/** Only the panels that actually animate import this, so framer-motion stays off the boot chunk. */
export function ReducedMotion({ children }: { children: ReactNode }) {
  const reduceMotion = useSettings((s) => s.reduceMotion);
  return <MotionConfig reducedMotion={reduceMotion ? 'always' : 'never'}>{children}</MotionConfig>;
}
