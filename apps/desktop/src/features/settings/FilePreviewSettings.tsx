import { availablePreviewKinds } from '@bayon/core';
import { Checkbox } from '@bayon/design-system';
import { SettingCard, SettingRow } from './SettingCard';
import { useSettings } from './store';

/**
 * Which file types open in the rendered preview instead of the diff. One row
 * per kind that ships a renderer, so a new renderer appears here — and in the
 * header control — without touching this file.
 */
export function FilePreviewSettings() {
  const previewKinds = useSettings((state) => state.previewKinds);
  const setPreviewKind = useSettings((state) => state.setPreviewKind);
  const kinds = availablePreviewKinds();

  return (
    <SettingCard
      settingId="file-preview"
      title="Open as preview"
      description="Files of these types open in the rendered preview instead of the diff. Every file keeps a header control to switch between the two."
    >
      <div className="flex flex-col">
        {kinds.map((kind) => (
          <SettingRow
            key={kind.id}
            title={kind.label}
            description={kind.extensions.join(' ')}
            control={
              <Checkbox
                checked={previewKinds[kind.id] === true}
                onCheckedChange={(value) => setPreviewKind(kind.id, value === true)}
                aria-label={`Open ${kind.label} files in the preview`}
              />
            }
          />
        ))}
      </div>
    </SettingCard>
  );
}
