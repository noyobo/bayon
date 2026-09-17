import { FluentProvider } from '@fluentui/react-provider';
import {
  type UseArrowNavigationGroupOptions,
  useArrowNavigationGroup,
  useFocusFinders,
  useRestoreFocusSource,
  useRestoreFocusTarget,
  useUncontrolledFocus,
} from '@fluentui/react-tabster';
import type { ReactNode } from 'react';

export function FocusProvider({
  children,
  targetDocument,
}: {
  children: ReactNode;
  targetDocument: Document;
}) {
  return (
    <FluentProvider className="contents" targetDocument={targetDocument}>
      {children}
    </FluentProvider>
  );
}

export function useArrowFocusGroup(options: UseArrowNavigationGroupOptions) {
  return useArrowNavigationGroup(options);
}

export function useAppFocusFinders() {
  return useFocusFinders();
}

export function useAppRestoreFocusSource() {
  return useRestoreFocusSource();
}

export function useAppRestoreFocusTarget() {
  return useRestoreFocusTarget();
}

export function useAppUncontrolledFocus() {
  return useUncontrolledFocus();
}
