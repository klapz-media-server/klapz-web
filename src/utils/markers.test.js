import { describe, expect, it } from 'vitest';
import { skippableSpans, spanAt } from './markers';

// Bull S05E01's credits as detection found them, an intro, and a bookmark.
const markers = [
  { id: 'c', kind: 'CREDITS', startMs: 2_442_257, endMs: 2_467_160, final: true },
  { id: 'i', kind: 'INTRO', startMs: 30_000, endMs: 90_500, final: false },
  { id: 'b', kind: 'BOOKMARK', startMs: 60_000, endMs: null, final: false },
  { id: 'x', kind: 'CREDITS', startMs: 2_000, endMs: 1_000, final: false },
];

describe('skippableSpans', () => {
  it('keeps intros and credits in order, in seconds, and leaves bookmarks out', () => {
    expect(skippableSpans(markers)).toEqual([
      { id: 'i', kind: 'INTRO', start: 30, end: 90.5, final: false },
      { id: 'c', kind: 'CREDITS', start: 2442.257, end: 2467.16, final: true },
    ]);
    expect(skippableSpans(undefined)).toEqual([]);
  });
});

describe('spanAt', () => {
  const spans = skippableSpans(markers);

  it('finds the span playing, until its last second', () => {
    expect(spanAt(spans, 29.9)).toBeNull();
    expect(spanAt(spans, 30)?.id).toBe('i');
    expect(spanAt(spans, 89.4)?.id).toBe('i');
    expect(spanAt(spans, 89.6)).toBeNull();
    expect(spanAt(spans, 2450)?.id).toBe('c');
  });
});
