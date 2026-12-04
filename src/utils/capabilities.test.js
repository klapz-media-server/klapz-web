import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copiesHdr } from './capabilities';

function browser({ userAgent = 'Mozilla/5.0 Chrome/131.0', supported = true } = {}) {
  const decodingInfo = vi.fn().mockResolvedValue({ supported });
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  Object.defineProperty(navigator, 'mediaCapabilities', { value: { decodingInfo }, configurable: true });
  return decodingInfo;
}

afterEach(() => {
  vi.restoreAllMocks();
  delete navigator.mediaCapabilities;
});

describe('copiesHdr', () => {
  it('asks for the 10-bit profile as PQ at the picture size', async () => {
    const decodingInfo = browser();
    expect(await copiesHdr('hevc', { width: 1920, height: 802, bitrate: 8731762 })).toBe(true);
    expect(decodingInfo).toHaveBeenCalledWith(
      expect.objectContaining({
        video: expect.objectContaining({
          contentType: 'video/mp4; codecs="hvc1.2.4.L153.90"',
          width: 1920,
          height: 802,
          transferFunction: 'pq',
        }),
      }),
    );
  });

  it('follows what the browser decodes', async () => {
    browser({ supported: false });
    expect(await copiesHdr('av1', { width: 3840, height: 1600 })).toBe(false);
  });

  it('never copies to Firefox, which does not tone-map', async () => {
    const decodingInfo = browser({ userAgent: 'Mozilla/5.0 Gecko/20100101 Firefox/133.0' });
    expect(await copiesHdr('hevc', { width: 1280, height: 720 })).toBe(false);
    expect(decodingInfo).not.toHaveBeenCalled();
  });

  it('knows no HDR profile of H.264', async () => {
    browser();
    expect(await copiesHdr('h264', { width: 1920, height: 1080 })).toBe(false);
  });
});

// A browser like Chrome 152, measured to decode VP8 in WebM and not in MP4.
const CHROME = new Set([
  'video/mp4; codecs="avc1.640028"',
  'video/mp4; codecs="vp09.00.40.08"',
  'audio/mp4; codecs="mp4a.40.2"',
  'video/mp4; codecs="mp4a.40.2"',
  'video/webm; codecs="vp8"',
  'video/webm; codecs="vp09.00.40.08"',
  'video/webm; codecs="vorbis"',
  'video/webm; codecs="opus"',
]);

describe('capabilities', () => {
  let canDecodeVideo;
  let directPlayMime;

  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal('MediaSource', { isTypeSupported: (type) => CHROME.has(type) });
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe');
    ({ canDecodeVideo, directPlayMime } = await import('./capabilities'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('decodes a VP8 copy, which the server sends in WebM', () => {
    expect(canDecodeVideo('vp8')).toBe(true);
    expect(canDecodeVideo('vp9')).toBe(true);
    expect(canDecodeVideo('hevc')).toBe(false);
  });

  it('plays a VP8 WebM as it is, VP8 being decoded in WebM', () => {
    expect(directPlayMime({ container: 'webm', videoCodec: 'vp8', audioCodec: 'vorbis' })).toBe('video/webm');
  });

  it('plays a VP9 WebM and an H.264 MP4 as they are', () => {
    expect(directPlayMime({ container: 'webm', videoCodec: 'vp9', audioCodec: 'opus' })).toBe('video/webm');
    expect(directPlayMime({ container: 'mp4', videoCodec: 'h264', audioCodec: 'aac' })).toBe('video/mp4');
  });

  it('refuses a codec the browser decodes in another container only', () => {
    expect(directPlayMime({ container: 'mp4', videoCodec: 'vp8', audioCodec: 'aac' })).toBeNull();
  });

  it('refuses a container the browser does not read', () => {
    expect(directPlayMime({ container: 'mkv', videoCodec: 'vp9', audioCodec: 'opus' })).toBeNull();
  });
});
