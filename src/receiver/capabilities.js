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

/**
 * `[codec, codec string at 1080p, codec string at 2160p]` in the 10-bit profile HDR comes in, asked
 * with each transfer: the platform answers yes only when the TV behind it displays that HDR.
 */
const HDR_VIDEO = [
  ['hevc', 'hev1.2.4.L120.B0', 'hev1.2.4.L150.B0'],
  ['vp9', 'vp09.02.40.10', 'vp09.02.50.10'],
  ['av1', 'av01.0.08M.10', 'av01.0.12M.10'],
];

/** As `MediaStream.video.color.transfer` names them → as the platform's `eotf` does. */
const HDR_TRANSFERS = { pq: 'smpte2084', hlg: 'arib-std-b67' };

/**
 * `[profile, codec string at 1080p, codec string at 2160p]`: 5 (Dolby Vision alone) and 8 (over an
 * HDR10, SDR or HLG base layer), the profiles a Cast device plays, as the server announces them.
 */
const DOLBY_VISION = [
  [5, 'dvh1.05.03', 'dvh1.05.06'],
  [8, 'dvh1.08.03', 'dvh1.08.06'],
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
  // The transfer rides in the type, as the platform reads it: `canDisplayType` has no argument for it.
  const hdr = (column, width, height) =>
    Object.fromEntries(
      Object.entries(HDR_TRANSFERS).map(([transfer, eotf]) => [
        transfer,
        HDR_VIDEO.filter((row) => supports(`video/mp4; codecs="${row[column]}"; eotf=${eotf}`, undefined, width, height)).map(
          ([codec]) => codec,
        ),
      ]),
    );
  const dolbyVision = (column, width, height) =>
    DOLBY_VISION.filter((row) => supports('video/mp4', row[column], width, height)).map(([profile]) => profile);
  return {
    video: VIDEO.filter(([, mime, hd]) => supports(mime, hd, 1920, 1080)).map(([codec]) => codec),
    videoUhd: VIDEO.filter(([, mime, , uhd]) => uhd && supports(mime, uhd, 3840, 2160)).map(([codec]) => codec),
    hdr: hdr(1, 1920, 1080),
    hdrUhd: hdr(2, 3840, 2160),
    dolbyVision: dolbyVision(1, 1920, 1080),
    dolbyVisionUhd: dolbyVision(2, 3840, 2160),
    audio: [...BASELINE_AUDIO, ...AUDIO.filter(([, mime, id]) => supports(mime, id)).map(([codec]) => codec)],
  };
}
