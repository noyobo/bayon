import { availablePreviewKinds } from '@bayon/core';
import { Checkbox } from '@bayon/design-system';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@bayon/design-system/select';
import { Fragment } from 'react';
import { MERMAID_LOOK_OPTIONS, normalizeMermaidLook } from '@/features/file-view/mermaidLook';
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
  const mermaidLook = useSettings((state) => state.mermaidLook);
  const setMermaidLook = useSettings((state) => state.setMermaidLook);
  const kinds = availablePreviewKinds();

  return (
    <Fragment>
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
      <SettingCard
        settingId="mermaid-diagram-style"
        title="Mermaid diagram style"
        description="Choose a style for Markdown diagrams or use the diagram's own style. The palette follows the app theme."
        action={
          <Select
            value={mermaidLook}
            onValueChange={(value) => setMermaidLook(normalizeMermaidLook(value))}
          >
            <SelectTrigger className="h-8 w-40" aria-label="Mermaid diagram style">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MERMAID_LOOK_OPTIONS.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
    </Fragment>
  );
}
