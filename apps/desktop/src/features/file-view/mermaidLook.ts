export const MERMAID_LOOK_OPTIONS = [
  { value: 'auto', label: 'Follow diagram' },
  { value: 'neo', label: 'Neo' },
  { value: 'classic', label: 'Classic' },
  { value: 'handDrawn', label: 'Hand-drawn' },
] as const;

export type MermaidLook = (typeof MERMAID_LOOK_OPTIONS)[number]['value'];

export function normalizeMermaidLook(value: unknown): MermaidLook {
  return MERMAID_LOOK_OPTIONS.find((option) => option.value === value)?.value ?? 'auto';
}

export function mermaidLookConfig(value: unknown): {
  look?: Exclude<MermaidLook, 'auto'>;
  secure: string[];
} {
  const look = normalizeMermaidLook(value);
  return look === 'auto' ? { secure: [] } : { look, secure: ['look'] };
}
