import { describe, expect, it } from 'bun:test';
import {
  byteChangeTone,
  formatByteChange,
  formatByteChangeTitle,
  formatBytes,
} from '@angkorgit/core';

describe('formatBytes', () => {
  it('uses B under 1 KB', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(999)).toBe('999 B');
  });

  it('uses one decimal under 10 KB / MB', () => {
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(10 * 1024)).toBe('10 KB');
    expect(formatBytes(1.5 * 1024 * 1024)).toBe('1.5 MB');
  });
});

describe('formatByteChange', () => {
  it('hides when both sides are missing', () => {
    expect(formatByteChange(null, null)).toBeNull();
  });

  it('shows one side for added or deleted', () => {
    expect(formatByteChange(null, 2048)).toBe('2 KB');
    expect(formatByteChange(2048, null)).toBe('2 KB');
  });

  it('collapses equal sizes and compares when they differ', () => {
    expect(formatByteChange(4096, 4096)).toBe('4 KB');
    expect(formatByteChange(1024, 2048)).toBe('1 KB → 2 KB');
  });
});

describe('formatByteChangeTitle', () => {
  it('uses exact bytes', () => {
    expect(formatByteChangeTitle(null, 2048)).toBe('2048 bytes');
    expect(formatByteChangeTitle(1024, 2048)).toBe('1024 → 2048 bytes');
  });
});

describe('byteChangeTone', () => {
  it('warns when larger, success when smaller, danger when deleted', () => {
    expect(byteChangeTone(1024, 2048)).toBe('warning');
    expect(byteChangeTone(2048, 1024)).toBe('success');
    expect(byteChangeTone(2048, null)).toBe('danger');
  });

  it('stays muted for added, equal, or unknown', () => {
    expect(byteChangeTone(null, 2048)).toBe('muted');
    expect(byteChangeTone(2048, 2048)).toBe('muted');
    expect(byteChangeTone(null, null)).toBe('muted');
  });
});
