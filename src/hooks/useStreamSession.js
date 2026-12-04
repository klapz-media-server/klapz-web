import { useEffect, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { START_STREAM, STOP_STREAM } from '../graphql/mutations';
import { serverUrl } from '../servers/serverStore';
import { castReceiver } from '../cast/castProfile';
import { canDecodeAudio, canDecodeVideo, copiesHdr, directPlayMime } from '../utils/capabilities';
import { sendBeacon } from '../utils/gqlBeacon';
import { copyableVideoCodecs, manifestMime } from '../utils/streamProtocol';

const CLIENT_IDENTIFIER = (() => {
  try {
    const stored = localStorage.getItem('open-web.client-id');
    if (stored) return stored;
    const id = crypto.randomUUID();
    localStorage.setItem('open-web.client-id', id);
    return id;
  } catch {
    return 'open-web';
  }
})();

let counter = 0;

/** This browser, as `buildStreamInput` asks of a player. */
const BROWSER = {
  canDecodeVideo,
  canDecodeAudio,
  directPlayMime,
  protocol: (asked) => (asked === 'HLS' ? 'HLS' : 'DASH'),
  // Shaka draws all three: an ASS subtitle stays ASS, any other text comes as WebVTT, and
  // pictures (PGS, DVD, DVB) come as TTML, drawn over the video rather than burned in.
  subtitleFormats: ['WEBVTT', 'ASS', 'TTML'],
  burnsSubtitle: () => false,
  encodeCap: () => null,
  copiesHdr,
  // Browsers are not asked about Dolby Vision: a copy shows its base layer.
  dolbyVisionProfiles: () => [],
};

/** Who plays the stream: this browser, or the Chromecast whose capabilities `request.cast` holds. */
export function receiverFor(request) {
  return request?.cast ? castReceiver(request.cast) : BROWSER;
}

/**
 * The startStream input for a request, and what the player will play.
 *
 * `request` is `{ audioId, subtitleId, quality, noDirectPlay, positionMs, protocol, cast }`, where
 * `quality` is 'original' (copy the video when possible), 'auto' (every quality
 * announced, the player choosing among them) or a video bitrate cap in bits per second,
 * `protocol` is 'DASH' (the default) or 'HLS', and `cast` the capabilities of the Chromecast the
 * stream is for (`cast/protocol.js`), null for this browser. `hdr`: the file's HDR video may reach
 * the player as it is (the receiver's `copiesHdr`).
 */
export function buildStreamInput({ file, version, request, playbackId, key, hdr = false }) {
  const receiver = receiverFor(request);
  const streams = file.streams ?? [];
  const audio = streams.find((s) => s.id === request.audioId) ?? streams.find((s) => s.kind === 'AUDIO');
  const subtitle = request.subtitleId ? streams.find((s) => s.id === request.subtitleId) : null;
  const defaultAudio = streams.find((s) => s.kind === 'AUDIO' && s.isDefault) ?? streams.find((s) => s.kind === 'AUDIO');

  // A player only plays a file's default audio track, and draws none of its subtitles.
  const mime =
    request.quality === 'original' && !request.noDirectPlay && !subtitle && audio?.id === defaultAudio?.id
      ? receiver.directPlayMime(version, audio?.codec)
      : null;

  const protocol = receiver.protocol(request.protocol);
  const copyable = copyableVideoCodecs(protocol).filter((codec) => receiver.canDecodeVideo(codec, version.width));
  const copies = copyable.includes(version.videoCodec?.toLowerCase());
  const burn = !!subtitle && receiver.burnsSubtitle(subtitle);
  const asked = typeof request.quality === 'number' ? request.quality : null;
  // A player that cannot take every encode the server would make is sent only those it can.
  const cap = copies ? null : receiver.encodeCap(version);

  return {
    mime,
    // What the player loads the stream's address as: the file's type, or the manifest's.
    loadMime: mime ?? manifestMime(protocol),
    input: {
      file: file.id,
      directPlay: !!mime,
      protocol,
      audioTrack: audio?.id ?? null,
      subtitleTrack: subtitle?.id ?? null,
      subtitles: subtitle ? (burn ? 'BURN' : 'TEXT') : 'NONE',
      subtitleFormats: receiver.subtitleFormats,
      subtitleScale: 1,
      maxVideoBitrate: cap && asked ? Math.min(cap, asked) : (cap ?? asked),
      convertAudio: !!audio && !receiver.canDecodeAudio(audio.codec),
      // Sent as they are when the player decodes them (HEVC in Chrome with a hardware decoder)
      // and the protocol carries them.
      videoCodecs: copyable,
      // Left false, the server tone-maps HDR video to SDR, which it never copies.
      hdr,
      // A copy of Dolby Vision in one of these keeps it; in another, only its base layer is shown.
      dolbyVisionProfiles: receiver.dolbyVisionProfiles(version),
      // Adaptive on the client's side, as a browser player does it: the manifest lists the
      // copy of the video (with its real codec) and every encode, and the player chooses by the
      // link. Video that cannot be copied (a codec the player cannot decode, or that the
      // protocol does not carry) goes the same way: the player plays the encodes.
      quality: request.quality === 'auto' || !copies ? 'CLIENT_ADAPTIVE' : 'FIXED',
      positionMs: Math.max(0, Math.round(request.positionMs ?? 0)),
      key,
      playbackId,
      clientIdentifier: CLIENT_IDENTIFIER,
      clientProduct: request.cast ? 'Klapz Web (Chromecast)' : 'Klapz Web',
    },
    subtitle,
  };
}

/**
 * Starts a stream of `file` on the server for `request`, restarts it when the
 * request changes, and stops it when the player goes away.
 */
export function useStreamSession({ file, version, request, playbackId }) {
  const client = useApolloClient();
  const [state, setState] = useState({ status: 'idle' });
  const sessionRef = useRef(null);
  const requestKey = JSON.stringify(request);

  useEffect(() => {
    if (!file || !version || !request) return undefined;
    let cancelled = false;
    let started = null;
    const key = `${playbackId}-${++counter}`;
    setState((s) => ({ ...s, status: 'starting', error: null }));

    const stop = (session) =>
      client.mutate({ mutation: STOP_STREAM, variables: { input: { session: session.id } } }).catch(() => {});

    // Sent on the next tick: an effect torn down at once (React's double mount in development,
    // a request changed twice in a row) never reaches the server.
    const timer = setTimeout(async () => {
      const hdr = await receiverFor(request).copiesHdr(file, version);
      if (cancelled) return;
      const { input, loadMime, subtitle } = buildStreamInput({ file, version, request, playbackId, key, hdr });
      client
        .mutate({ mutation: START_STREAM, variables: { input } })
        .then(({ data }) => {
          const payload = data?.startStream;
          const error = payload?.userErrors?.[0];
          if (cancelled) {
            if (payload?.session) stop(payload.session);
            return;
          }
          if (error || !payload?.stream) {
            setState({ status: 'error', error: error ?? { code: 'UNKNOWN' } });
            return;
          }
          started = payload.session;
          sessionRef.current = payload.session;
          setState({
            status: 'ready',
            // The server hands out paths (`/streams/…?token=…`): on the chosen server.
            stream: {
              ...payload.stream,
              url: serverUrl(payload.stream.url),
              subtitlesUrl: serverUrl(payload.stream.subtitlesUrl),
              subtitleFiles: (payload.stream.subtitleFiles ?? []).map((f) => ({ ...f, url: serverUrl(f.url) })),
              markers: payload.stream.markers?.nodes ?? [],
            },
            session: payload.session,
            mime: loadMime,
            input,
            subtitle,
            startTime: input.positionMs / 1000,
            // The Chromecast profile the stream was made for, null for this browser.
            cast: request.cast ?? null,
          });
        })
        .catch((e) => {
          if (!cancelled) setState({ status: 'error', error: { code: 'NETWORK', message: e.message } });
        });
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (started) {
        stop(started);
        if (sessionRef.current === started) sessionRef.current = null;
      }
    };
    // `request` is compared by value through requestKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, file, version, requestKey, playbackId]);

  // Closing the tab skips React's cleanup: stop the stream with a keepalive request.
  useEffect(() => {
    const onHide = () => {
      if (sessionRef.current) sendBeacon(STOP_STREAM, { input: { session: sessionRef.current.id } });
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, []);

  return state;
}
