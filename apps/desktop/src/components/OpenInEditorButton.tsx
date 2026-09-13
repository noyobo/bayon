import { DropdownMenuItem, SplitButton } from '@angkorgit/design-system';
import { toast } from 'sonner';
import { EditorIcon } from '@/components/EditorIcon';
import { logger } from '@/core/logger';
import { useRepo } from '@/features/repository/store';
import {
  isStaleEditor,
  openInChosenEditor,
  showOpenInEditorControl,
  useEditors,
} from '@/features/settings/editors';
import { type ExternalEditor, externalEditorLabel, useSettings } from '@/features/settings/store';

export function OpenInEditorButton() {
  const repo = useRepo((s) => s.repo);
  const editorId = useSettings((s) => s.externalEditor);
  const setExternalEditor = useSettings((s) => s.setExternalEditor);
  const { editors, loading } = useEditors();

  if (!repo || !showOpenInEditorControl(editors, editorId, loading)) return null;

  const label = externalEditorLabel(editorId);
  const stale = !loading && isStaleEditor(editors, editorId);

  const openCurrent = () => {
    void logger.click('open-in-editor', 'title-bar');
    if (editorId === 'none') {
      toast.error('Configure an external editor in Settings first');
      return;
    }
    if (stale) {
      toast.error(
        `${label} is not installed on this machine any more — pick another editor in Settings → Integrations`,
      );
      return;
    }
    void openInChosenEditor(repo.path, editorId);
  };

  const menu =
    editors.length > 0
      ? editors.map((editor) => (
          <DropdownMenuItem
            key={editor.id}
            className={editor.id === editorId ? 'bg-primary/10' : undefined}
            onClick={() => {
              void logger.click('switch-editor', 'title-bar');
              setExternalEditor(editor.id as ExternalEditor);
            }}
          >
            <EditorIcon id={editor.id} />
            {editor.label}
          </DropdownMenuItem>
        ))
      : undefined;

  return (
    <SplitButton
      className="no-drag shrink-0 self-center"
      size="icon-sm"
      aria-label={`Open repository in ${label}`}
      hint={`Open repository in ${label}`}
      menuLabel="Choose editor"
      menuAlign="end"
      menu={menu}
      onClick={openCurrent}
    >
      <EditorIcon id={editorId} />
    </SplitButton>
  );
}
