import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copiesHdr } from './capabilities';

const version = { videoCodec: 'hevc', width: 3840, height: 2160, bitrate: 40_000_000, frameRate: 23.976 };
const fileWith = (video) => ({ streams: [{ kind: 'AUDIO' }, { kind: 'VIDEO', video }] });
const pq = fileWith({ color: { transfer: 'smpte2084' } });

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

// Answers are cached per codec, transfer and size: each test asks a size of its own.
describe('copiesHdr', () => {
  it('asks for the source at 10 bits with its transfer and HDR10 metadata', async () => {
    const decodingInfo = browser();
    expect(await copiesHdr(pq, version)).toBe(true);
    expect(decodingInfo).toHaveBeenCalledWith({
      type: 'media-source',
      video: {
        contentType: 'video/mp4; codecs="hvc1.2.4.L153.90"',
        width: 3840,
        height: 2160,
        bitrate: 40_000_000,
        framerate: 23.976,
        transferFunction: 'pq',
        colorGamut: 'rec2020',
        hdrMetadataType: 'smpteSt2086',
      },
    });
  });

  it('names HLG as Media Capabilities does', async () => {
    const decodingInfo = browser();
    await copiesHdr(fileWith({ color: { transfer: 'arib-std-b67' } }), { ...version, width: 1920, height: 1080 });
    expect(decodingInfo.mock.calls[0][0].video).toMatchObject({ transferFunction: 'hlg' });
    expect(decodingInfo.mock.calls[0][0].video).not.toHaveProperty('hdrMetadataType');
  });

  it('follows what the browser decodes', async () => {
    browser({ supported: false });
    expect(await copiesHdr(pq, { ...version, videoCodec: 'av1', width: 3840, height: 1600 })).toBe(false);
  });

  it('never copies to Firefox, which does not tone-map', async () => {
    const decodingInfo = browser({ userAgent: 'Mozilla/5.0 Gecko/20100101 Firefox/133.0' });
    expect(await copiesHdr(pq, { ...version, width: 1280, height: 720 })).toBe(false);
    expect(decodingInfo).not.toHaveBeenCalled();
  });

  it('is false for SDR video, Dolby Vision profiles 5 and 7 and H.264', async () => {
    const decodingInfo = browser();
    expect(await copiesHdr(fileWith({ color: { transfer: 'bt709' } }), version)).toBe(false);
    expect(await copiesHdr(fileWith({ color: { transfer: 'smpte2084' }, dolbyVision: { profile: 5 } }), version)).toBe(false);
    expect(await copiesHdr(fileWith({ color: { transfer: 'smpte2084' }, dolbyVision: { profile: 7 } }), version)).toBe(false);
    expect(await copiesHdr(pq, { ...version, videoCodec: 'h264' })).toBe(false);
    expect(decodingInfo).not.toHaveBeenCalled();
  });

  it('keeps Dolby Vision profile 8.1, whose base layer is HDR10', async () => {
    browser();
    const dv8 = fileWith({ color: { transfer: 'smpte2084' }, dolbyVision: { profile: 8 } });
    expect(await copiesHdr(dv8, { ...version, width: 2560, height: 1440 })).toBe(true);
  });

  it('is false when the browser cannot say', async () => {
    browser().mockRejectedValue(new TypeError('unknown member'));
    expect(await copiesHdr(pq, { ...version, videoCodec: 'vp9', width: 1920, height: 800 })).toBe(false);
    delete navigator.mediaCapabilities;
    expect(await copiesHdr(pq, { ...version, width: 1024, height: 576 })).toBe(false);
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
