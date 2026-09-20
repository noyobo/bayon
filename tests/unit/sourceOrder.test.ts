import { describe, expect, it } from 'bun:test';
import { expectOrder, sliceBetween } from '../sourceOrder';

// These two guard ~40 structural assertions. A broken helper would un-guard all of
// them silently, so it gets its own check.
describe('expectOrder', () => {
  it('accepts needles in order', () => {
    expect(() => expectOrder('a b c', 'a', 'b', 'c')).not.toThrow();
  });

  it('rejects a missing needle instead of treating -1 as earliest', () => {
    expect(() => expectOrder('b c', 'a', 'b')).toThrow('not in source: a');
  });

  it('rejects needles out of order', () => {
    expect(() => expectOrder('b a', 'a', 'b')).toThrow('precedes');
  });
});

describe('sliceBetween', () => {
  it('returns the region between the markers', () => {
    expect(sliceBetween('head<body>tail', '<', '>')).toBe('<body');
  });

  it('rejects a missing start marker', () => {
    expect(() => sliceBetween('body', '<', '>')).toThrow('not in source: <');
  });

  it('rejects an end marker that never follows, rather than widening the region', () => {
    expect(() => sliceBetween('>body<', '<', '>')).toThrow('not after <: >');
  });

  it('looks for the end past the start, so a marker can carry the end character', () => {
    expect(sliceBetween('x class="a b" y', 'class="a', '"')).toBe('class="a b');
  });
});
