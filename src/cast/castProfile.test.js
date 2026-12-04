import { describe, expect, it } from 'vitest';
import { buildStreamInput } from '../hooks/useStreamSession';
import { castReceiver, reachableFromCast } from './castProfile';

const version = (container, videoCodec, audioCodec, width = 1920) => ({ container, videoCodec, audioCodec, width });

/** What receivers report: a Chromecast (3rd generation), a Chromecast with Google TV (4K), a Google TV Streamer. */
const DEVICES = {
  h264: { video: ['h264', 'vp8'], videoUhd: [], audio: ['aac', 'mp3', 'opus', 'vorbis', 'flac'] },
  hevc: { video: ['h264', 'hevc', 'vp9', 'vp8'], videoUhd: ['h264', 'hevc', 'vp9'], audio: ['aac', 'mp3', 'opus', 'flac'] },
  av1: { video: ['h264', 'hevc', 'vp9', 'av1', 'vp8'], videoUhd: ['h264', 'hevc', 'vp9', 'av1'], audio: ['aac', 'mp3', 'opus', 'flac', 'ac3', 'eac3'] },
};

const file = (videoCodec, audioCodec, subtitles = []) => ({
  id: 'file',
  streams: [
    { id: 'v', kind: 'VIDEO', codec: videoCodec },
    { id: 'a', kind: 'AUDIO', codec: audioCodec, isDefault: true },
    ...subtitles.map(([id, codec]) => ({ id, kind: 'SUBTITLE', codec })),
  ],
});

function castInput({ videoCodec = 'h264', audioCodec = 'aac', container = 'mkv', width = 1920, quality = 'auto', subtitleId = null, profile = 'h264', subtitles = [] } = {}) {
  return buildStreamInput({
    file: file(videoCodec, audioCodec, subtitles),
    version: version(container, videoCodec, audioCodec, width),
    request: { audioId: 'a', subtitleId, quality, protocol: 'HLS', cast: DEVICES[profile] },
    playbackId: 'p',
    key: 'k',
  });
}

describe('castReceiver', () => {
  it('plays MP4 and WebM files as they are when the device decodes their codecs', () => {
    const h264 = castReceiver(DEVICES.h264);
    expect(h264.directPlayMime(version('mp4', 'h264', 'aac'))).toBe('video/mp4');
    expect(h264.directPlayMime(version('webm', 'vp8', 'opus'))).toBe('video/webm');
    expect(h264.directPlayMime(version('mkv', 'h264', 'aac'))).toBeNull();
    expect(h264.directPlayMime(version('mp4', 'hevc', 'aac'))).toBeNull();
    expect(castReceiver(DEVICES.hevc).directPlayMime(version('mp4', 'hevc', 'aac'))).toBe('video/mp4');
  });

  it('sends AC-3 and E-AC-3 as they are only to a device whose amplifier takes them', () => {
    expect(castReceiver(DEVICES.h264).directPlayMime(version('mp4', 'h264', 'ac3'))).toBeNull();
    expect(castReceiver(DEVICES.av1).directPlayMime(version('mp4', 'h264', 'eac3'))).toBe('video/mp4');
  });

  it('judges a picture wider than 1080p against what the device decodes in 4K', () => {
    expect(castReceiver(DEVICES.h264).directPlayMime(version('mp4', 'h264', 'aac', 3840))).toBeNull();
    expect(castReceiver(DEVICES.hevc).directPlayMime(version('mp4', 'h264', 'aac', 3840))).toBe('video/mp4');
  });
});

describe('HDR on a Chromecast', () => {
  /** A Google TV Streamer on a 4K TV showing HDR10 and Dolby Vision, not HLG. */
  const streamer = {
    ...DEVICES.av1,
    hdr: { pq: ['hevc', 'vp9', 'av1'], hlg: [] },
    hdrUhd: { pq: ['hevc', 'vp9', 'av1'], hlg: [] },
    dolbyVision: [5, 8],
    dolbyVisionUhd: [5, 8],
  };
  const hdrFile = (transfer, profile) => ({
    id: 'file',
    streams: [
      {
        id: 'v',
        kind: 'VIDEO',
        codec: 'hevc',
        video: { color: { transfer }, dolbyVision: profile ? { profile } : null },
      },
      { id: 'a', kind: 'AUDIO', codec: 'eac3', isDefault: true },
    ],
  });
  const uhd = version('mkv', 'hevc', 'eac3', 3840);

  it('copies HDR the TV displays, and tone-maps the rest', async () => {
    const receiver = castReceiver(streamer);
    expect(await receiver.copiesHdr(hdrFile('smpte2084'), uhd)).toBe(true);
    expect(await receiver.copiesHdr(hdrFile('arib-std-b67'), uhd)).toBe(false);
    expect(await receiver.copiesHdr(hdrFile('bt709'), uhd)).toBe(false);
    // A device that reports no HDR (one from before it was asked) is tone-mapped to.
    expect(await castReceiver(DEVICES.av1).copiesHdr(hdrFile('smpte2084'), uhd)).toBe(false);
  });

  it('keeps Dolby Vision for a device that decodes its profile', async () => {
    const receiver = castReceiver(streamer);
    expect(receiver.dolbyVisionProfiles(uhd)).toEqual([5, 8]);
    expect(await receiver.copiesHdr(hdrFile(null, 5), uhd)).toBe(true);
    // Without Dolby Vision, profile 5 has nothing else to show and profile 8 its HDR10.
    const hdr10Only = castReceiver({ ...streamer, dolbyVision: [], dolbyVisionUhd: [] });
    expect(await hdr10Only.copiesHdr(hdrFile(null, 5), uhd)).toBe(false);
    expect(await hdr10Only.copiesHdr(hdrFile('smpte2084', 8), uhd)).toBe(true);
  });

  it('asks the server to keep it', () => {
    const { input } = buildStreamInput({
      file: hdrFile('smpte2084', 8),
      version: uhd,
      request: { audioId: 'a', quality: 'original', cast: streamer },
      playbackId: 'p',
      key: 'k',
      hdr: true,
    });
    expect(input).toMatchObject({ hdr: true, dolbyVisionProfiles: [5, 8], videoCodecs: ['h264', 'hevc', 'vp9', 'av1'] });
    expect(input.convertAudio).toBe(false);
  });
});

describe('buildStreamInput for a Chromecast', () => {
  it('asks for DASH whatever this browser was set to, and for a copy only of what the device decodes', () => {
    const { input } = castInput({ videoCodec: 'hevc', profile: 'h264' });
    expect(input.protocol).toBe('DASH');
    expect(input.videoCodecs).toEqual(['h264', 'vp8']);
    expect(input.quality).toBe('CLIENT_ADAPTIVE');
    expect(castInput({ videoCodec: 'hevc', profile: 'hevc' }).input.videoCodecs).toEqual(['h264', 'hevc', 'vp8', 'vp9']);
    expect(castInput({ videoCodec: 'av1', profile: 'av1' }).input.videoCodecs).toEqual(['h264', 'hevc', 'vp8', 'vp9', 'av1']);
  });

  it('copies the video at the original quality when the device decodes it', () => {
    const { input, loadMime } = castInput({ quality: 'original' });
    expect(input.directPlay).toBe(false);
    expect(input.quality).toBe('FIXED');
    expect(loadMime).toBe('application/dash+xml');
  });

  it('sends a file it reads as it is', () => {
    const { input, loadMime } = castInput({ container: 'mp4', quality: 'original' });
    expect(input.directPlay).toBe(true);
    expect(loadMime).toBe('video/mp4');
  });

  it('converts audio the device only passes through', () => {
    expect(castInput({ audioCodec: 'ac3' }).input.convertAudio).toBe(true);
    expect(castInput({ audioCodec: 'opus' }).input.convertAudio).toBe(false);
  });

  it('sends text subtitles as WebVTT and burns pictures in', () => {
    const subtitles = [
      ['srt', 'subrip'],
      ['pgs', 'hdmv_pgs_subtitle'],
    ];
    const text = castInput({ subtitles, subtitleId: 'srt' }).input;
    expect(text.subtitles).toBe('TEXT');
    expect(text.subtitleFormats).toEqual(['WEBVTT']);
    expect(castInput({ subtitles, subtitleId: 'pgs' }).input.subtitles).toBe('BURN');
  });

  it('keeps a device without 4K H.264 off the 4K encode', () => {
    const { input } = castInput({ videoCodec: 'hevc', width: 3840, profile: 'h264' });
    expect(input.videoCodecs).toEqual([]);
    expect(input.maxVideoBitrate).toBe(20e6);
    expect(castInput({ videoCodec: 'hevc', width: 3840, profile: 'h264', quality: 4e6 }).input.maxVideoBitrate).toBe(4e6);
    expect(castInput({ videoCodec: 'hevc', width: 3840, profile: 'hevc' }).input.maxVideoBitrate).toBeNull();
  });

  it('names itself apart from the browser player', () => {
    expect(castInput().input.clientProduct).toBe('Klapz Web (Chromecast)');
  });
});

describe('reachableFromCast', () => {
  it('tells apart an address on this computer', () => {
    expect(reachableFromCast('http://127.0.0.1:32500/')).toBe(false);
    expect(reachableFromCast('http://localhost:32500/')).toBe(false);
    expect(reachableFromCast('http://[::1]:32500/')).toBe(false);
    expect(reachableFromCast('http://192.168.1.10:32500/')).toBe(true);
    expect(reachableFromCast('https://media.example.com/')).toBe(true);
  });
});
