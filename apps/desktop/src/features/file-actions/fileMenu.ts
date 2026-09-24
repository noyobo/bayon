/** Actions that read one blob. A directory row keeps the item and disables it. */
const DISABLED_ON_FOLDER = new Set([
  'blame',
  'history',
  'edit',
  'remote',
  'ignore-file',
  'ignore-extension',
]);

export function fileMenuItemDisabled(
  action: 'blame' | 'history' | 'edit' | 'remote' | 'ignore-file' | 'ignore-extension',
  folder: boolean,
  otherwise = false,
): boolean {
  return (folder && DISABLED_ON_FOLDER.has(action)) || otherwise;
}
