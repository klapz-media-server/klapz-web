import { describe, expect, it } from 'vitest';
import { chapterSegments, thumbnailUrl } from './SeekBar';

const THUMBNAILS = { url: '/previews/c5b0fb2bb2e3e561c5b2b74baa00c9fc662c5967', intervalMs: 2000, count: 73 };

describe('thumbnailUrl', () => {
  it('asks for the picture nearest the time, at its own time', () => {
    expect(thumbnailUrl(THUMBNAILS, 3.1)).toBe(`${THUMBNAILS.url}/4000`);
    expect(thumbnailUrl(THUMBNAILS, 0.9)).toBe(`${THUMBNAILS.url}/0`);
  });

  it('asks past the last picture, as key frames are fewer than steps', () => {
    // 55 key frame pictures over 150 s: the last is at 144.72 s, not at 108 s.
    const keyFrames = { ...THUMBNAILS, count: 55 };
    expect(thumbnailUrl(keyFrames, 143.5)).toBe(`${THUMBNAILS.url}/144000`);
    expect(thumbnailUrl(THUMBNAILS, -5)).toBe(`${THUMBNAILS.url}/0`);
  });

  it('gives nothing for a file without thumbnails', () => {
    expect(thumbnailUrl(null, 12)).toBeNull();
    expect(thumbnailUrl({ ...THUMBNAILS, count: 0 }, 12)).toBeNull();
  });
});

describe('chapterSegments', () => {
  const chapter = (index, startMs) => ({ id: String(index), index, startMs, endMs: startMs + 1, title: null });

  it('cuts the bar at each chapter, in order', () => {
    const segments = chapterSegments([chapter(2, 50_000), chapter(1, 0), chapter(3, 75_000)], 100);
    expect(segments.map(({ start, end, chapter }) => [start, end, chapter.index])).toEqual([
      [0, 0.5, 1],
      [0.5, 0.75, 2],
      [0.75, 1, 3],
    ]);
  });

  it('keeps a piece before a first chapter that starts late', () => {
    const segments = chapterSegments([chapter(1, 20_000), chapter(2, 60_000)], 100);
    expect(segments[0]).toEqual({ start: 0, end: 0.2, chapter: null });
    expect(segments).toHaveLength(3);
  });

  it('leaves the bar whole with fewer than two chapters, or none past the end', () => {
    expect(chapterSegments([], 100)).toEqual([{ start: 0, end: 1, chapter: null }]);
    expect(chapterSegments([chapter(1, 0)], 100)).toHaveLength(1);
    expect(chapterSegments([chapter(1, 0), chapter(2, 200_000)], 100)).toHaveLength(1);
    expect(chapterSegments([chapter(1, 0), chapter(2, 50_000)], 0)).toHaveLength(1);
  });
});
