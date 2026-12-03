/**
 * What this browser decodes, to tell the server what to convert.
 *
 * `startStream` leaves the decision to the client in three places:
 * `directPlay` (send the file as is), `convertAudio` (the browser cannot
 * take the audio) and `quality: CLIENT_ADAPTIVE` (every quality listed, the player picks —
 * also used when the video codec cannot be decoded, the copy being dropped by the player).
 */

const VIDEO_CODECS = {
  h264: 'avc1.640028',
  avc: 'avc1.640028',
  hevc: 'hvc1.1.6.L120.90',
  h265: 'hvc1.1.6.L120.90',
  vp9: 'vp09.00.40.08',
  vp8: 'vp8',
  av1: 'av01.0.08M.08',
};

const AUDIO_CODECS = {
  aac: 'mp4a.40.2',
  mp3: 'mp4a.40.34',
  ac3: 'ac-3',
  eac3: 'ec-3',
  opus: 'opus',
  flac: 'flac',
  vorbis: 'vorbis',
};

/** Containers a <video> element reads natively. */
const NATIVE_CONTAINERS = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm' };

const cache = new Map();

function mseSupports(type) {
  if (cache.has(type)) return cache.get(type);
  let ok = false;
  try {
    ok = typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported(type);
  } catch {
    ok = false;
  }
  cache.set(type, ok);
  return ok;
}

export function canDecodeVideo(codec) {
  const id = VIDEO_CODECS[codec?.toLowerCase()];
  return !!id && mseSupports(`video/mp4; codecs="${id}"`);
}

export function canDecodeAudio(codec) {
  const id = AUDIO_CODECS[codec?.toLowerCase()];
  return !!id && mseSupports(`audio/mp4; codecs="${id}"`);
}

/** The MIME type to play the original file with, or null when it cannot be played as is. */
export function directPlayMime(version, audioCodec) {
  const mime = NATIVE_CONTAINERS[version?.container?.toLowerCase()];
  if (!mime) return null;
  if (!canDecodeVideo(version.videoCodec) || !canDecodeAudio(audioCodec ?? version.audioCodec)) return null;
  const probe = document.createElement('video');
  return probe.canPlayType(mime) ? mime : null;
}

/** HDR transfers, as `MediaStream.video.color.transfer` names them and as Media Capabilities does. */
const HDR_TRANSFERS = { smpte2084: 'pq', 'arib-std-b67': 'hlg' };

/** 10-bit codecs: HDR video is 10-bit, which the 8-bit probes above say nothing of. */
const HDR_VIDEO_CODECS = {
  hevc: 'hvc1.2.4.L153.B0',
  h265: 'hvc1.2.4.L153.B0',
  vp9: 'vp09.02.51.10',
  av1: 'av01.0.13M.10',
};

/**
 * Whether this browser shows `file`'s HDR video as it is (`startStream`'s `hdr`): on an HDR
 * screen, decoding its codec at 10 bits with its transfer. False for SDR video, for which it
 * means nothing, for Dolby Vision profiles 5 (no HDR10 base layer for a browser to show) and 7
 * (an enhancement layer a browser does not play), and when the browser cannot say: HDR video is
 * then tone-mapped, as for an SDR screen. Read at each stream, so a window moved to another
 * screen counts from the next one.
 */
export async function playsHdr(file, version) {
  const video = file.streams?.find((s) => s.kind === 'VIDEO')?.video;
  const transferFunction = HDR_TRANSFERS[video?.color?.transfer];
  const id = HDR_VIDEO_CODECS[version.videoCodec?.toLowerCase()];
  if (!transferFunction || !id || [5, 7].includes(video.dolbyVision?.profile)) return false;
  if (!window.matchMedia?.('(dynamic-range: high)').matches) return false;
  try {
    const { supported } = await navigator.mediaCapabilities.decodingInfo({
      type: 'media-source',
      video: {
        contentType: `video/mp4; codecs="${id}"`,
        width: version.width || 1920,
        height: version.height || 1080,
        bitrate: version.bitrate || 20_000_000,
        framerate: version.frameRate || 24,
        transferFunction,
        colorGamut: 'rec2020',
        // HDR10's static metadata; HLG has none.
        ...(transferFunction === 'pq' && { hdrMetadataType: 'smpteSt2086' }),
      },
    });
    return !!supported;
  } catch {
    // No Media Capabilities, or none of its HDR members: MediaSource cannot tell HDR apart.
    return false;
  }
}
