import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { currentCastSession } from '../cast/castSdk';

const IDLE = {
  loaded: false,
  paused: true,
  started: false,
  ended: false,
  waiting: false,
  currentTime: 0,
  duration: 0,
  buffered: 0,
  rate: 1,
  volume: 1,
  muted: false,
  error: null,
};

/**
 * While `enabled` (a Cast session is connected), the media `load` describes played on the
 * Chromecast, and its state mirrored the way `useMediaState` mirrors a <video>, with the same
 * commands: the player's interface drives either. Null when not enabled.
 *
 * `load` is `{ url, contentType, startTime, title, subtitle, image, tracks, activeTrackId }`, null
 * while there is nothing to play; `tracks` are subtitles served beside the stream,
 * `{ trackId, url, language, label }`. A new `url` loads again; a new `activeTrackId` alone
 * switches the subtitle on the device. Leaving stops what the device plays, the session staying
 * up for the next playback.
 */
export function useCastPlayback(enabled, load) {
  const [state, setState] = useState(IDLE);
  const remoteRef = useRef(null); // { player, controller }
  const loadRef = useRef(load);
  loadRef.current = load;
  const active = !!enabled;
  const url = active ? load?.url ?? null : null;

  // The device's player, followed while this plays on it.
  useEffect(() => {
    if (!active) return undefined;
    const fw = window.cast.framework;
    const player = new fw.RemotePlayer();
    const controller = new fw.RemotePlayerController(player);
    remoteRef.current = { player, controller };
    const sync = () => {
      const media = currentCastSession()?.getMediaSession();
      const idle = player.playerState === 'IDLE';
      const finished = idle && media?.idleReason === 'FINISHED';
      // The receiver gave up on the media after loading it (a codec it could not decode, say).
      const failed = idle && media?.idleReason === 'ERROR';
      setState((s) => ({
        ...s,
        loaded: player.isMediaLoaded || s.loaded,
        paused: player.isPaused || player.playerState === 'IDLE',
        started: s.started || player.playerState === 'PLAYING',
        ended: finished || (s.ended && player.playerState === 'IDLE'),
        waiting: player.playerState === 'BUFFERING',
        currentTime: finished ? s.duration : player.isMediaLoaded ? player.currentTime : s.currentTime,
        duration: player.duration || s.duration,
        buffered: player.currentTime || s.currentTime,
        rate: media?.playbackRate || 1,
        volume: player.volumeLevel ?? s.volume,
        muted: !!player.isMuted,
        error: failed ? { code: 'MEDIA_ERROR' } : s.error,
      }));
    };
    controller.addEventListener(fw.RemotePlayerEventType.ANY_CHANGE, sync);
    return () => {
      controller.removeEventListener(fw.RemotePlayerEventType.ANY_CHANGE, sync);
      remoteRef.current = null;
      setState(IDLE);
    };
  }, [active]);

  const loadAt = useCallback((startTime) => {
    const session = currentCastSession();
    const media = loadRef.current;
    if (!session || !media) return;
    const { chrome } = window;
    const info = new chrome.cast.media.MediaInfo(media.url, media.contentType);
    info.contentUrl = media.url;
    info.streamType = chrome.cast.media.StreamType.BUFFERED;
    const metadata = new chrome.cast.media.GenericMediaMetadata();
    metadata.title = media.title ?? '';
    if (media.subtitle) metadata.subtitle = media.subtitle;
    if (media.image) metadata.images = [new chrome.cast.Image(media.image)];
    info.metadata = metadata;
    info.tracks = (media.tracks ?? []).map((t) => {
      const track = new chrome.cast.media.Track(t.trackId, chrome.cast.media.TrackType.TEXT);
      track.trackContentId = t.url;
      track.trackContentType = 'text/vtt';
      track.subtype = chrome.cast.media.TextTrackType.SUBTITLES;
      track.name = t.label ?? null;
      track.language = t.language ?? null;
      return track;
    });
    const request = new chrome.cast.media.LoadRequest(info);
    request.currentTime = startTime ?? 0;
    request.autoplay = true;
    request.activeTrackIds = media.activeTrackId != null ? [media.activeTrackId] : [];
    setState((s) => ({ ...s, loaded: false, ended: false, waiting: true, error: null, currentTime: request.currentTime }));
    session.loadMedia(request).then(
      () => setState((s) => ({ ...s, waiting: false })),
      (e) => setState((s) => ({ ...s, waiting: false, error: { code: String(e?.code ?? e ?? 'LOAD_FAILED') } })),
    );
  }, []);

  // A new stream is loaded where it starts.
  useEffect(() => {
    if (!url) return;
    loadAt(loadRef.current.startTime);
  }, [url, loadAt]);

  // A subtitle served beside the stream is switched on the device, without loading again.
  const activeTrackId = load?.activeTrackId ?? null;
  useEffect(() => {
    const media = currentCastSession()?.getMediaSession();
    if (!media || !state.loaded) return;
    const ids = activeTrackId != null ? [activeTrackId] : [];
    const current = media.activeTrackIds ?? [];
    if (current.length === ids.length && current.every((id, i) => id === ids[i])) return;
    media.editTracksInfo(new window.chrome.cast.media.EditTracksInfoRequest(ids), () => {}, () => {});
  }, [activeTrackId, state.loaded]);

  // Leaving the player stops what the device plays; the session stays for the next one.
  useEffect(() => {
    if (!active) return undefined;
    return () => currentCastSession()?.getMediaSession()?.stop(null, () => {}, () => {});
  }, [active]);

  const stateRef = useRef(state);
  stateRef.current = state;

  const seek = useCallback(
    (time) => {
      const remote = remoteRef.current;
      const { duration, ended, loaded } = stateRef.current;
      const to = Math.max(0, duration ? Math.min(duration - 0.1, time) : time);
      // A media that played out is gone from the device: watching again loads it again.
      if (ended || !loaded || !remote) {
        loadAt(to);
        return;
      }
      remote.player.currentTime = to;
      remote.controller.seek();
      setState((s) => ({ ...s, currentTime: to }));
    },
    [loadAt],
  );

  const commands = useMemo(
    () => ({
      togglePlay: () => {
        if (stateRef.current.ended) seek(0);
        else remoteRef.current?.controller.playOrPause();
      },
      seek,
      seekBy: (delta) => seek(stateRef.current.currentTime + delta),
      setVolume: (value) => {
        const remote = remoteRef.current;
        if (!remote) return;
        remote.player.volumeLevel = Math.max(0, Math.min(1, value));
        remote.controller.setVolumeLevel();
        if (remote.player.isMuted && value > 0) remote.controller.muteOrUnmute();
      },
      toggleMute: () => remoteRef.current?.controller.muteOrUnmute(),
      // The sender's remote controller sets no playback speed.
      setRate: null,
    }),
    [seek],
  );

  return useMemo(() => (active ? { ...state, ...commands } : null), [active, state, commands]);
}
