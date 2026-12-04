import { HDR_TRANSFERS } from '../utils/capabilities';

/**
 * What a Chromecast is sent, from what its receiver says it decodes (`cast/protocol.js`).
 *
 * The file goes as it is (direct play) when the device reads its container and codecs; otherwise
 * DASH, the video copied when the device decodes it at the file's size, encoded in H.264 otherwise,
 * the audio in AAC. A DASH manifest's encodes are listed beside the copy, and the receiver's player
 * drops a quality it cannot decode, as a browser does. HDR video is copied as it is when the TV
 * behind the device displays its HDR, and Dolby Vision keeps its own when the device decodes its
 * profile; otherwise the server tone-maps it to SDR.
 */

/** Containers the receiver's <video> reads, and the type it is told for each. */
const CONTAINERS = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm' };

/** Subtitles drawn as pictures (a Blu-ray's, a DVD's, a broadcast's), as `MediaStream.codec` names them. */
const PICTURE_SUBTITLES = new Set([
  'pgs',
  'hdmv_pgs_subtitle',
  'vobsub',
  'dvd_subtitle',
  'dvdsub',
  'dvb_subtitle',
  'dvbsub',
  'xsub',
]);

/** The best encode a device that cannot decode H.264 above 1080p is sent: the server's 1080p rung. */
const HD_ENCODE_CAP = 20e6;

const UHD_WIDTH = 1920;

export function isPictureSubtitle(codec) {
  return PICTURE_SUBTITLES.has(codec?.toLowerCase());
}

/**
 * The Chromecast of `capabilities` `{ video, videoUhd, audio }`, in the shape `buildStreamInput`
 * asks of a player: DASH only (the server copies only H.264 into HLS), subtitles as WebVTT beside
 * the stream — the one text format every receiver draws — and pictures burned in.
 */
export function castReceiver(capabilities) {
  const has = (list, codec) => (list ?? []).includes(codec?.toLowerCase());
  const canDecodeVideo = (codec, width) =>
    width > UHD_WIDTH ? has(capabilities.videoUhd, codec) : has(capabilities.video, codec);
  const canDecodeAudio = (codec) => has(capabilities.audio, codec);
  const dolbyVisionProfiles = (version) =>
    (version?.width > UHD_WIDTH ? capabilities.dolbyVisionUhd : capabilities.dolbyVision) ?? [];
  return {
    canDecodeVideo,
    canDecodeAudio,
    directPlayMime(version, audioCodec) {
      const mime = CONTAINERS[version?.container?.toLowerCase()];
      if (!mime) return null;
      return canDecodeVideo(version.videoCodec, version.width) && canDecodeAudio(audioCodec ?? version.audioCodec)
        ? mime
        : null;
    },
    protocol: () => 'DASH',
    subtitleFormats: ['WEBVTT'],
    burnsSubtitle: (track) => isPictureSubtitle(track?.codec),
    dolbyVisionProfiles,
    /**
     * Whether `file`'s HDR video may reach the device as it is (`startStream`'s `hdr`): it decodes
     * its Dolby Vision profile, or the TV displays its transfer in the codec at its size. Dolby
     * Vision profile 5 has no HDR10 for a device without Dolby Vision to fall back on, and profile
     * 7 an enhancement layer none plays: tone-mapped then, as in a browser.
     */
    copiesHdr(file, version) {
      const video = file?.streams?.find((s) => s.kind === 'VIDEO')?.video;
      const profile = video?.dolbyVision?.profile;
      if (profile != null && dolbyVisionProfiles(version).includes(profile)) return Promise.resolve(true);
      const transfer = HDR_TRANSFERS[video?.color?.transfer];
      if (!transfer || [5, 7].includes(profile)) return Promise.resolve(false);
      const displayed = (version?.width > UHD_WIDTH ? capabilities.hdrUhd : capabilities.hdr)?.[transfer];
      return Promise.resolve(has(displayed, version?.videoCodec));
    },
    // Above 1080p, the server adds a 4K encode a device without 4K H.264 could not play.
    encodeCap: (version) => (version?.width > UHD_WIDTH && !has(capabilities.videoUhd, 'h264') ? HD_ENCODE_CAP : null),
  };
}

/** Whether a Cast device on the network can reach `url`: not one on this computer's loopback. */
export function reachableFromCast(url) {
  try {
    const host = new URL(url).hostname;
    return !(host === 'localhost' || host.endsWith('.localhost') || /^127\./.test(host) || host === '[::1]');
  } catch {
    return true;
  }
}
