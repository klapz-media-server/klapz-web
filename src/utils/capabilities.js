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

/** The container a copy of the video comes in over DASH, fragmented MP4 otherwise. */
const COPY_CONTAINERS = { vp8: 'video/webm' };

/** Whether this browser decodes a copy of the video as the server sends it. */
export function canDecodeVideo(codec) {
  const name = codec?.toLowerCase();
  const id = VIDEO_CODECS[name];
  return !!id && mseSupports(`${COPY_CONTAINERS[name] ?? 'video/mp4'}; codecs="${id}"`);
}

export function canDecodeAudio(codec) {
  const id = AUDIO_CODECS[codec?.toLowerCase()];
  return !!id && mseSupports(`audio/mp4; codecs="${id}"`);
}

/** HDR transfers, as `MediaStream.video.color.transfer` names them and as Media Capabilities does. */
export const HDR_TRANSFERS = { smpte2084: 'pq', 'arib-std-b67': 'hlg' };

// HDR is never 8-bit: what a copy of HDR video asks of the decoder is its 10-bit profile.
const HDR_VIDEO_CODECS = {
  hevc: 'hvc1.2.4.L153.90',
  h265: 'hvc1.2.4.L153.90',
  vp9: 'vp09.02.51.10',
  av1: 'av01.0.13M.10',
};

const hdrCache = new Map();

/**
 * Whether `file`'s HDR video may reach this browser as it is (`startStream`'s `hdr`): it
 * decodes the codec's 10-bit profile with the source's transfer, then shows it in HDR on an HDR
 * screen and brings it to SDR itself on another, as Chromium and Safari do. Firefox draws PQ as
 * if it were SDR, washed out: the server tone-maps for it. No API tells whether a browser
 * tone-maps, hence the user agent. False for SDR video, for which it means nothing, for Dolby
 * Vision profiles 5 (no HDR10 base layer for a browser to show) and 7 (an enhancement layer a
 * browser does not play), and when the browser cannot say: HDR video is then tone-mapped.
 */
export function copiesHdr(file, version) {
  const video = file?.streams?.find((s) => s.kind === 'VIDEO')?.video;
  const transferFunction = HDR_TRANSFERS[video?.color?.transfer];
  const id = HDR_VIDEO_CODECS[version?.videoCodec?.toLowerCase()];
  if (
    !transferFunction ||
    !id ||
    [5, 7].includes(video.dolbyVision?.profile) ||
    /firefox/i.test(navigator.userAgent) ||
    !navigator.mediaCapabilities?.decodingInfo
  ) {
    return Promise.resolve(false);
  }
  const width = version.width || 1920;
  const height = version.height || 1080;
  const key = `${id} ${transferFunction} ${width}x${height}`;
  if (!hdrCache.has(key)) {
    let query;
    try {
      query = navigator.mediaCapabilities.decodingInfo({
        type: 'media-source',
        video: {
          contentType: `video/mp4; codecs="${id}"`,
          width,
          height,
          bitrate: version.bitrate || 10_000_000,
          framerate: version.frameRate || 24,
          transferFunction,
          colorGamut: 'rec2020',
          // HDR10's static metadata; HLG has none.
          ...(transferFunction === 'pq' && { hdrMetadataType: 'smpteSt2086' }),
        },
      });
    } catch (e) {
      query = Promise.reject(e);
    }
    // A browser without Media Capabilities' HDR members rejects them: tone-mapped.
    hdrCache.set(key, Promise.resolve(query).then((info) => !!info?.supported, () => false));
  }
  return hdrCache.get(key);
}

/**
 * The MIME type to play the original file with, or null when it cannot be played as is.
 *
 * The codecs are asked for in the file's own container: Chrome decodes VP8 in WebM but not in
 * MP4, so asking about MP4 would turn every VP8 WebM into a conversion.
 */
export function directPlayMime(version, audioCodec) {
  const mime = NATIVE_CONTAINERS[version?.container?.toLowerCase()];
  if (!mime) return null;
  const video = VIDEO_CODECS[version.videoCodec?.toLowerCase()];
  const audio = AUDIO_CODECS[(audioCodec ?? version.audioCodec)?.toLowerCase()];
  if (!video || !audio) return null;
  if (!mseSupports(`${mime}; codecs="${video}"`) || !mseSupports(`${mime}; codecs="${audio}"`)) return null;
  const probe = document.createElement('video');
  return probe.canPlayType(mime) ? mime : null;
}
