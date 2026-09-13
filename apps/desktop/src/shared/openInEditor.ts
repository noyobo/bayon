export function editorInstalled(editors: Array<{ id: string }>, id: string): boolean {
  return editors.some((editor) => editor.id === id);
}

export function isStaleEditor(editors: Array<{ id: string }>, id: string): boolean {
  return id !== 'none' && !editorInstalled(editors, id);
}

/** Hide the title-bar control only when nothing is installed and Settings is None. */
export function showOpenInEditorControl(
  editors: Array<{ id: string }>,
  id: string,
  loading: boolean,
): boolean {
  if (loading) return id !== 'none';
  return editors.length > 0 || id !== 'none';
}
