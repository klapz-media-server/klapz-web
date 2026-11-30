import { describe, expect, it } from 'vitest';
import { thumbnailUrl } from './SeekBar';

const THUMBNAILS = { url: '/previews/c5b0fb2bb2e3e561c5b2b74baa00c9fc662c5967', intervalMs: 2000, count: 73 };

describe('thumbnailUrl', () => {
  it('asks for the picture nearest the time, at its own time', () => {
    expect(thumbnailUrl(THUMBNAILS, 3.1)).toBe(`${THUMBNAILS.url}/4000`);
    expect(thumbnailUrl(THUMBNAILS, 0.9)).toBe(`${THUMBNAILS.url}/0`);
  });

  it('keeps to the pictures there are', () => {
    expect(thumbnailUrl(THUMBNAILS, 10_000)).toBe(`${THUMBNAILS.url}/144000`);
    expect(thumbnailUrl(THUMBNAILS, -5)).toBe(`${THUMBNAILS.url}/0`);
  });

  it('gives nothing for a file without thumbnails', () => {
    expect(thumbnailUrl(null, 12)).toBeNull();
    expect(thumbnailUrl({ ...THUMBNAILS, count: 0 }, 12)).toBeNull();
  });
});
