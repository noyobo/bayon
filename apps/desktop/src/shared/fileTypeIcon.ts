import { generateManifest, type IconPackValue, type Manifest } from 'material-icon-theme';

/** Default Material manifest, no framework pack. */
export const fileTypeManifest: Manifest = generateManifest({
  activeIconPack: 'none' as IconPackValue,
});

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
export function fileTypeIconId(
  path: string,
  light = false,
  manifest: Manifest = fileTypeManifest,
): string {
  const name = path.split('/').pop()?.toLowerCase() ?? '';
  const fallback = fromLayer(manifest, light, (m) => m.file) ?? 'file';
  if (!name) return fallback;

  const byName = fromLayer(manifest, light, (m) => m.fileNames?.[name]);
  if (byName) return byName;

  let from = name.indexOf('.');
  while (from !== -1) {
    const ext = name.slice(from + 1);
    const byExt = fromLayer(manifest, light, (m) => m.fileExtensions?.[ext]);
    if (byExt) return byExt;
    from = name.indexOf('.', from + 1);
  }

  return fallback;
}
