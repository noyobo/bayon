import { SplitButton } from '@bayon/design-system';
import type { ReactNode } from 'react';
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

export function OpenInEditorButton({
  filePath,
  source = 'title-bar',
  leading,
}: {
  /** Repo-relative file. Omit to open the repository root. */
  filePath?: string;
  source?: string;
  /** Shown only with the button, so a divider does not linger when the control hides. */
  leading?: ReactNode;
} = {}) {
  const repo = useRepo((s) => s.repo);
  const editorId = useSettings((s) => s.externalEditor);
  const setExternalEditor = useSettings((s) => s.setExternalEditor);
  const { editors, loading } = useEditors();

  if (!repo || !showOpenInEditorControl(editors, editorId, loading)) return null;

  const label = externalEditorLabel(editorId);
  const stale = !loading && isStaleEditor(editors, editorId);
  const actionLabel = filePath ? `Open in ${label}` : `Open repository in ${label}`;

  return (
    <>
      {leading}
      <SplitButton
        className="no-drag shrink-0 self-center"
        size="icon-sm"
        aria-label={actionLabel}
        hint={actionLabel}
        hintSide={filePath ? 'left' : 'top'}
        menuLabel="Choose editor"
        menuAlign="end"
        menu={openInToolMenu(
          editors,
          editorId,
          'switch-editor',
          (id) => setExternalEditor(id as ExternalEditor),
          (id) => <EditorIcon id={id} />,
          source,
        )}
        onClick={() =>
          runOpenInTool({
            clickEvent: 'open-in-editor',
            selectedId: editorId,
            label,
            stale,
            noneMessage: 'Configure an external editor in Settings first',
            staleKind: 'editor',
            source,
            onOpen: () =>
              void openInChosenEditor(filePath ? `${repo.path}/${filePath}` : repo.path, editorId),
          })
        }
      >
        <EditorIcon id={editorId} />
      </SplitButton>
    </>
  );
}
