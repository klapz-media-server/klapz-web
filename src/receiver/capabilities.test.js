import { describe, expect, it } from 'vitest';
import { probeCapabilities } from './capabilities';

describe('probeCapabilities', () => {
  it('reports each codec at the sizes the device decodes it', () => {
    const decoded = new Set(['avc1.640028', 'hev1.1.6.L120.B0', 'hev1.1.6.L150.B0', 'vp8', 'opus', 'ec-3']);
    const capabilities = probeCapabilities((_mime, codecs) => decoded.has(codecs));
    expect(capabilities).toEqual({
      video: ['h264', 'hevc', 'vp8'],
      videoUhd: ['hevc'],
      audio: ['aac', 'mp3', 'opus', 'eac3'],
    });
  });

  it('counts a probe that throws as a no', () => {
    const capabilities = probeCapabilities(() => {
      throw new Error('not ready');
    });
    expect(capabilities).toEqual({ video: [], videoUhd: [], audio: ['aac', 'mp3'] });
  });
});
