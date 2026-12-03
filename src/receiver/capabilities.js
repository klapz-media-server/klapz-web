/**
 * What this Cast device decodes, asked of the platform (`CastReceiverContext.canDisplayType`),
 * which knows its decoders and, for audio, what the TV or amplifier behind it takes.
 */

/** `[codec, MIME type, codec string at 1080p, codec string at 2160p]`. */
const VIDEO = [
  ['h264', 'video/mp4', 'avc1.640028', 'avc1.640033'],
  ['hevc', 'video/mp4', 'hev1.1.6.L120.B0', 'hev1.1.6.L150.B0'],
  ['vp9', 'video/mp4', 'vp09.00.40.08', 'vp09.00.50.08'],
  ['av1', 'video/mp4', 'av01.0.08M.08', 'av01.0.12M.08'],
  ['vp8', 'video/webm', 'vp8', null],
];

const AUDIO = [
  ['opus', 'audio/webm', 'opus'],
  ['vorbis', 'audio/webm', 'vorbis'],
  ['flac', 'audio/mp4', 'flac'],
  // Passed through to an amplifier, when the one connected takes them.
  ['ac3', 'audio/mp4', 'ac-3'],
  ['eac3', 'audio/mp4', 'ec-3'],
];

/** Every Cast device decodes these. */
const BASELINE_AUDIO = ['aac', 'mp3'];

/** `canDisplay(mimeType, codecs, width, height)`, as `canDisplayType` takes it. */
export function probeCapabilities(canDisplay) {
  const supports = (...args) => {
    try {
      return !!canDisplay(...args);
    } catch {
      return false;
    }
  };
  return {
    video: VIDEO.filter(([, mime, hd]) => supports(mime, hd, 1920, 1080)).map(([codec]) => codec),
    videoUhd: VIDEO.filter(([, mime, , uhd]) => uhd && supports(mime, uhd, 3840, 2160)).map(([codec]) => codec),
    audio: [...BASELINE_AUDIO, ...AUDIO.filter(([, mime, id]) => supports(mime, id)).map(([codec]) => codec)],
  };
}
