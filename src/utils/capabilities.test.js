import { afterEach, describe, expect, it, vi } from 'vitest';
import { playsHdr } from './capabilities';

const version = { videoCodec: 'hevc', width: 3840, height: 2160, bitrate: 40_000_000, frameRate: 23.976 };
const fileWith = (video) => ({ streams: [{ kind: 'AUDIO' }, { kind: 'VIDEO', video }] });
const pq = fileWith({ color: { transfer: 'smpte2084' } });

function screen({ hdr = true, decodes = true, mediaCapabilities = true } = {}) {
  vi.stubGlobal('matchMedia', (query) => ({ matches: query === '(dynamic-range: high)' && hdr }));
  const decodingInfo = vi.fn(async () => ({ supported: decodes }));
  vi.stubGlobal('navigator', mediaCapabilities ? { mediaCapabilities: { decodingInfo } } : {});
  return decodingInfo;
}

afterEach(() => vi.unstubAllGlobals());

describe('playsHdr', () => {
  it('asks for the source at 10 bits with its transfer on an HDR screen', async () => {
    const decodingInfo = screen();
    expect(await playsHdr(pq, version)).toBe(true);
    expect(decodingInfo).toHaveBeenCalledWith({
      type: 'media-source',
      video: {
        contentType: 'video/mp4; codecs="hvc1.2.4.L153.B0"',
        width: 3840,
        height: 2160,
        bitrate: 40_000_000,
        framerate: 23.976,
        transferFunction: 'pq',
        colorGamut: 'rec2020',
      },
    });
  });

  it('names HLG as Media Capabilities does', async () => {
    const decodingInfo = screen();
    await playsHdr(fileWith({ color: { transfer: 'arib-std-b67' } }), version);
    expect(decodingInfo.mock.calls[0][0].video.transferFunction).toBe('hlg');
  });

  it('is false on an SDR screen', async () => {
    const decodingInfo = screen({ hdr: false });
    expect(await playsHdr(pq, version)).toBe(false);
    expect(decodingInfo).not.toHaveBeenCalled();
  });

  it('is false when the browser does not decode the HDR format', async () => {
    screen({ decodes: false });
    expect(await playsHdr(pq, version)).toBe(false);
  });

  it('is false for SDR video, Dolby Vision profile 5 and a codec with no 10-bit probe', async () => {
    const decodingInfo = screen();
    expect(await playsHdr(fileWith({ color: { transfer: 'bt709' } }), version)).toBe(false);
    expect(await playsHdr(fileWith({ color: { transfer: 'smpte2084' }, dolbyVision: { profile: 5 } }), version)).toBe(false);
    expect(await playsHdr(pq, { ...version, videoCodec: 'h264' })).toBe(false);
    expect(decodingInfo).not.toHaveBeenCalled();
  });

  it('keeps Dolby Vision profile 8.1, whose base layer is HDR10', async () => {
    screen();
    expect(await playsHdr(fileWith({ color: { transfer: 'smpte2084' }, dolbyVision: { profile: 8 } }), version)).toBe(true);
  });

  it('falls back on MediaSource without Media Capabilities', async () => {
    screen({ mediaCapabilities: false });
    const isTypeSupported = vi.fn((type) => type === 'video/mp4; codecs="av01.0.13M.10"');
    vi.stubGlobal('MediaSource', { isTypeSupported });
    expect(await playsHdr(pq, { ...version, videoCodec: 'av1' })).toBe(true);
    expect(await playsHdr(pq, { ...version, videoCodec: 'vp9' })).toBe(false);
  });

  it('falls back on MediaSource when the HDR members are refused', async () => {
    screen().mockRejectedValue(new TypeError('unknown member'));
    vi.stubGlobal('MediaSource', { isTypeSupported: () => true });
    expect(await playsHdr(pq, { ...version, videoCodec: 'h265' })).toBe(true);
  });
});
