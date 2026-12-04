import { afterEach, describe, expect, it, vi } from 'vitest';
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
