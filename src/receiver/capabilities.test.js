import { describe, expect, it } from 'vitest';
import { probeCapabilities } from './capabilities';

describe('probeCapabilities', () => {
  it('reports each codec at the sizes the device decodes it', () => {
    const decoded = new Set(['avc1.640028', 'hev1.1.6.L120.B0', 'hev1.1.6.L150.B0', 'vp8', 'opus', 'ec-3']);
    const capabilities = probeCapabilities((_mime, codecs) => decoded.has(codecs));
    expect(capabilities).toEqual({
      video: ['h264', 'hevc', 'vp8'],
      videoUhd: ['hevc'],
      hdr: { pq: [], hlg: [] },
      hdrUhd: { pq: [], hlg: [] },
      dolbyVision: [],
      dolbyVisionUhd: [],
      audio: ['aac', 'mp3', 'opus', 'eac3'],
    });
  });

  it('reports HDR by codec and transfer, and Dolby Vision by profile, at each size', () => {
    // A Google TV Streamer on a 4K TV showing HDR10 and Dolby Vision, not HLG.
    const decoded = new Set([
      'video/mp4; codecs="hev1.2.4.L120.B0"; eotf=smpte2084',
      'video/mp4; codecs="hev1.2.4.L150.B0"; eotf=smpte2084',
      'video/mp4; codecs="vp09.02.40.10"; eotf=smpte2084',
      'dvh1.05.03',
      'dvh1.05.06',
      'dvh1.08.03',
      'dvh1.08.06',
    ]);
    const capabilities = probeCapabilities((mime, codecs) => decoded.has(codecs ?? mime));
    expect(capabilities.hdr).toEqual({ pq: ['hevc', 'vp9'], hlg: [] });
    expect(capabilities.hdrUhd).toEqual({ pq: ['hevc'], hlg: [] });
    expect(capabilities.dolbyVision).toEqual([5, 8]);
    expect(capabilities.dolbyVisionUhd).toEqual([5, 8]);
  });

  it('counts a probe that throws as a no', () => {
    const capabilities = probeCapabilities(() => {
      throw new Error('not ready');
    });
    expect(capabilities).toEqual({
      video: [],
      videoUhd: [],
      hdr: { pq: [], hlg: [] },
      hdrUhd: { pq: [], hlg: [] },
      dolbyVision: [],
      dolbyVisionUhd: [],
      audio: ['aac', 'mp3'],
    });
  });
});
