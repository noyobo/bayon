import type { Manifest } from 'material-icon-theme';

const fallback = {
  file: 'file',
  folder: 'folder',
  folderExpanded: 'folder-open',
  rootFolder: 'folder-open',
  rootFolderExpanded: 'folder-open',
} as Manifest;

let current = fallback;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** The icon map is not needed to paint the HEAD row. Load it when a file list mounts. */
export function loadFileTypeManifest(): Promise<void> {
  pending ??= import('material-icon-theme').then(({ generateManifest }) => {
    // Empty pack = no framework overlays. `'none'` is not an IconPackValue.
    current = generateManifest({ activeIconPack: '' });
    for (const listener of listeners) listener();
  });
  return pending;
}

export function subscribeFileTypeManifest(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getFileTypeManifest(): Manifest {
  return current;
}

function fromLayer(
  manifest: Manifest,
  light: boolean,
  read: (layer: Manifest) => string | undefined,
): string | undefined {
  if (light && manifest.light) {
    const hit = read(manifest.light);
    if (hit) return hit;
  }
  return read(manifest);
}

/** Material icon id for a path's current filename. */
export function fileTypeIconId(path: string, light = false, manifest = current): string {
  const name = path.split('/').pop()?.toLowerCase() ?? '';
  const generic = fromLayer(manifest, light, (m) => m.file) ?? 'file';
  if (!name) return generic;

  const byName = fromLayer(manifest, light, (m) => m.fileNames?.[name]);
  if (byName) return byName;

  let from = name.indexOf('.');
  while (from !== -1) {
    const ext = name.slice(from + 1);
    const byExt = fromLayer(manifest, light, (m) => m.fileExtensions?.[ext]);
    if (byExt) return byExt;
    from = name.indexOf('.', from + 1);
  }

  return generic;
}
