import { Badge, Button, Hint, Kbd, PaneHeader, Spinner } from '@angkorgit/design-system';
import { FocusProvider, useAppUncontrolledFocus } from '@angkorgit/design-system/focus';
import { motion } from 'framer-motion';
import { Pencil, Save, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { ipc } from '@/core/ipc';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { ReducedMotion } from '@/shared/reducedMotion';
import { modKey } from '@/shared/utils';
import { editorCloseShortcut } from './editorClose';

export function EditorPanel({ file }: { file: string }) {
  return (
    <FocusProvider targetDocument={document}>
      <EditorPanelBody file={file} />
    </FocusProvider>
  );
}

function EditorPanelBody({ file }: { file: string }) {
  const uncontrolledFocus = useAppUncontrolledFocus();
  const repo = useRepo((s) => s.repo);
  const refreshStatus = useRepo((s) => s.refreshStatus);
  const closeEditor = useUi((s) => s.closeEditor);
  const [content, setContent] = useState<string | null>(null);
  const [savedContent, setSavedContent] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const path = repo?.path ?? '';
  const dirty = content !== null && content !== savedContent;

  useEffect(() => {
    let cancelled = false;
    void ipc
      .readFile(path, file)
      .then((text) => {
        if (!cancelled) {
          setContent(text);
          setSavedContent(text);
        }
      })
      .catch((error) => {
        toast.error(`Could not open ${file}: ${(error as { message?: string }).message ?? error}`);
        closeEditor();
      });
    return () => {
      cancelled = true;
    };
  }, [path, file, closeEditor]);

  const save = async () => {
    if (content === null || saving) return;
    setSaving(true);
    try {
      await ipc.writeFile(path, file, content);
      setSavedContent(content);
      toast.success(`${file} saved`);
      await refreshStatus();
    } catch (error) {
      toast.error(`Save failed: ${(error as { message?: string }).message ?? error}`);
    } finally {
      setSaving(false);
    }
  };

  const requestClose = () => {
    if (!dirty) {
      closeEditor();
      return;
    }
    void confirmDialog({
      title: 'Discard unsaved changes?',
      description: 'This file has unsaved edits. Close without saving?',
      path: file,
      confirmLabel: 'Close without saving',
      destructive: true,
    }).then((ok) => {
      if (ok) closeEditor();
    });
  };

  useEffect(() => {
    editorCloseShortcut.current = requestClose;
    return () => {
      editorCloseShortcut.current = null;
    };
  });

  return (
    <ReducedMotion>
      <motion.section
        className="flex h-full flex-col bg-transparent"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        aria-label={`Editing ${file}`}
      >
        <PaneHeader>
          <Hint
            label={
              <span className="flex items-center gap-1">
                Close <Kbd>Esc</Kbd>
              </span>
            }
          >
            <Button variant="ghost" size="icon-sm" aria-label="Close editor" onClick={requestClose}>
              <X className="size-4" />
            </Button>
          </Hint>
          <Pencil className="size-3.5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 select-none truncate font-mono text-xs">{file}</span>
          {dirty && <Badge tone="primary">unsaved</Badge>}
          <Hint
            label={
              !dirty ? (
                'No unsaved changes'
              ) : saving ? (
                'Saving…'
              ) : (
                <span className="flex items-center gap-1">
                  Save <Kbd>{modKey()}</Kbd>
                  <Kbd>S</Kbd>
                </span>
              )
            }
          >
            <Button size="sm" disabled={!dirty || saving} onClick={() => void save()}>
              {saving ? <Spinner className="text-primary-foreground" /> : <Save />}
              Save
            </Button>
          </Hint>
        </PaneHeader>

        {content === null ? (
          <div className="flex flex-1 items-center justify-center">
            <Spinner className="size-5" />
          </div>
        ) : (
          <textarea
            {...uncontrolledFocus}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            spellCheck={false}
            autoFocus
            aria-label={`Contents of ${file}`}
            className="min-h-0 flex-1 resize-none bg-transparent px-4 py-3 font-mono text-xs leading-5 text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60"
            style={{ tabSize: 4 }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                void save();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                requestClose();
              } else if (e.key === 'Tab') {
                e.preventDefault();
                const el = e.currentTarget;
                const { selectionStart, selectionEnd, value } = el;
                const next = `${value.slice(0, selectionStart)}\t${value.slice(selectionEnd)}`;
                setContent(next);
                requestAnimationFrame(() => {
                  el.selectionStart = el.selectionEnd = selectionStart + 1;
                });
              }
            }}
          />
        )}
      </motion.section>
    </ReducedMotion>
  );
}
