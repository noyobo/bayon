import { SplitButton } from '@bayon/design-system';
import { EditorIcon } from '@/components/EditorIcon';
import { openInToolMenu, runOpenInTool } from '@/components/OpenInToolButton';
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

  return (
    <SplitButton
      className="no-drag shrink-0 self-center"
      size="icon-sm"
      aria-label={`Open repository in ${label}`}
      hint={`Open repository in ${label}`}
      menuLabel="Choose editor"
      menuAlign="end"
      menu={openInToolMenu(
        editors,
        editorId,
        'switch-editor',
        (id) => setExternalEditor(id as ExternalEditor),
        (id) => <EditorIcon id={id} />,
      )}
      onClick={() =>
        runOpenInTool({
          clickEvent: 'open-in-editor',
          selectedId: editorId,
          label,
          stale,
          noneMessage: 'Configure an external editor in Settings first',
          staleKind: 'editor',
          onOpen: () => void openInChosenEditor(repo.path, editorId),
        })
      }
    >
      <EditorIcon id={editorId} />
    </SplitButton>
  );
}
