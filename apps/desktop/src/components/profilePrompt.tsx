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
import { UserRound } from 'lucide-react';
import { useRef } from 'react';
import { type IdentityProfile, useSettings } from '@/features/settings/store';
import { createPromptStore, usePromptHost } from './createPromptStore';

const useProfilePromptStore = createPromptStore<{ repoName: string }, IdentityProfile | null>(null);

export function pickProfile(repoName: string): Promise<IdentityProfile | null> {
  return useProfilePromptStore.getState().ask({ repoName });
}

export function ProfilePromptHost() {
  const { request, settle, open, onOpenChange } = usePromptHost(useProfilePromptStore, null);
  const profiles = useSettings((s) => s.profiles);
  const firstProfileRef = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-dialog-sm"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          firstProfileRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Which profile for {request?.repoName}?</DialogTitle>
          <DialogDescription>
            Commits and pushes in this repository will use the chosen profile's identity and
            accounts. Asked once — change it later from the toolbar.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col gap-dialog-gap">
            {profiles.map((profile, index) => (
              <button
                key={profile.id}
                ref={index === 0 ? firstProfileRef : undefined}
                type="button"
                className="flex items-center gap-3 rounded-shape-lg border border-border p-3 text-left transition-colors hover:border-accent-60 hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring"
                onClick={() => settle(profile)}
              >
                <UserRound className="size-4 shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{profile.label}</span>
                  <span className="block truncate text-xs text-faint">
                    {profile.name} · {profile.email}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => settle(null)}>
            Not now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
