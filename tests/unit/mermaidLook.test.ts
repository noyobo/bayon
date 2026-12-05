import { describe, expect, it } from 'bun:test';
import { mermaidLookConfig } from '../../apps/desktop/src/features/file-view/mermaidLook';

describe('Mermaid diagram style preference', () => {
  it('lets the diagram choose its look by default and falls back for unknown settings', () => {
    expect(mermaidLookConfig(undefined)).toEqual({ secure: [] });
    expect(mermaidLookConfig('unknown')).toEqual({ secure: [] });
    expect(mermaidLookConfig('auto')).toEqual({ secure: [] });
  });

  it('locks an explicitly selected look while leaving other appearance choices alone', () => {
    for (const look of ['neo', 'classic', 'handDrawn']) {
      expect(mermaidLookConfig(look)).toEqual({ look, secure: ['look'] });
    }
  });
});
