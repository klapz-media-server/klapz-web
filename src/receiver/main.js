/**
 * Klapz's Cast receiver: the page a Chromecast opens when a Klapz sender casts to it.
 *
 * The playback runs through Google's receiver framework (CAF), on this page's own <video>, so the
 * standard media messages keep working — the sender's controls, the TV remote, Google Home, the
 * phone's notification. Everything on screen is this page's: the idle screen, the backdrop, the
 * title, the timeline, the state. Beside that, the page tells the sender what the device decodes
 * (`cast/protocol.js`), so the server sends the file as it is, or copies or encodes the video,
 * for this device.
 */
import { CAST_NAMESPACE } from '../cast/protocol';
import { CHIPS, LETTERS, VIEWBOX } from '../components/Logo/logoPaths';
import { probeCapabilities } from './capabilities';
import { text } from './text';
import '../styles/global.css';
import './receiver.css';

const { framework } = cast;
const { EventType } = framework.events;

const $ = (id) => document.getElementById(id);
const els = {
  video: $('video'),
  backdrop: $('backdrop'),
  splash: $('splash'),
  splashText: $('splash-text'),
  spinner: $('spinner'),
  state: $('state'),
  info: $('info'),
  title: $('title'),
  subtitle: $('subtitle'),
  elapsed: $('elapsed'),
  remaining: $('remaining'),
  progress: $('progress'),
  error: $('error'),
};

// ---- logo
const logo = $('logo');
logo.setAttribute('viewBox', VIEWBOX);
logo.innerHTML = `<path class="letters" fill-rule="evenodd" d="${LETTERS}"/><path class="chips" fill-rule="evenodd" d="${CHIPS}"/>`;
els.splashText.textContent = text('Ready to cast');

// ---- framework
const context = framework.CastReceiverContext.getInstance();
const player = context.getPlayerManager();
player.setMediaElement(els.video);

let capabilities = null;
const deviceCapabilities = () => {
  capabilities ??= probeCapabilities((mime, codecs, width, height) => context.canDisplayType(mime, codecs, width, height));
  return capabilities;
};
const sendCapabilities = (senderId) =>
  context.sendCustomMessage(CAST_NAMESPACE, senderId, { type: 'CAPABILITIES', capabilities: deviceCapabilities() });

context.addCustomMessageListener(CAST_NAMESPACE, (event) => {
  if (event.data?.type === 'GET_CAPABILITIES') sendCapabilities(event.senderId);
});
context.addEventListener(framework.system.EventType.SENDER_CONNECTED, (event) => sendCapabilities(event.senderId));

// ---- what is shown
const clock = (seconds) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

const show = (el, visible) => {
  el.hidden = !visible;
};

let infoTimer = null;
/** The title and timeline: kept up while paused, for a few seconds after anything else. */
function revealInfo(seconds = 5) {
  if (!els.title.textContent) return;
  show(els.info, true);
  clearTimeout(infoTimer);
  if (seconds) infoTimer = setTimeout(() => !paused && show(els.info, false), seconds * 1000);
}

let paused = false;
function setState(icon) {
  els.state.dataset.icon = icon ?? '';
  show(els.state, !!icon);
}

function drawTime(currentTime) {
  const duration = player.getDuration();
  const ratio = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  els.progress.style.transform = `scaleX(${ratio})`;
  els.elapsed.textContent = clock(currentTime);
  els.remaining.textContent = duration > 0 ? `−${clock(duration - currentTime)}` : '';
}

/** Back to the idle screen: nothing loaded, or what was has ended. */
function idle() {
  paused = false;
  els.title.textContent = '';
  els.subtitle.textContent = '';
  els.backdrop.style.backgroundImage = '';
  document.body.dataset.playing = '';
  show(els.splash, true);
  show(els.info, false);
  show(els.spinner, false);
  setState(null);
}

function showMedia(media) {
  const metadata = media?.metadata ?? {};
  els.title.textContent = metadata.title ?? '';
  els.subtitle.textContent = metadata.subtitle ?? '';
  const image = metadata.images?.[0]?.url;
  els.backdrop.style.backgroundImage = image ? `url("${image.replace(/"/g, '%22')}")` : '';
  show(els.splash, false);
  show(els.error, false);
}

// A load shows what is coming over its backdrop, before the first picture.
player.setMessageInterceptor(framework.messages.MessageType.LOAD, (request) => {
  showMedia(request.media);
  document.body.dataset.playing = '';
  show(els.spinner, true);
  revealInfo(0);
  drawTime(request.currentTime ?? 0);
  return request;
});

player.addEventListener(EventType.PLAYER_LOAD_COMPLETE, () => {
  showMedia(player.getMediaInformation());
  revealInfo();
});

player.addEventListener(EventType.PLAYING, () => {
  paused = false;
  document.body.dataset.playing = 'true';
  show(els.spinner, false);
  setState(null);
});

player.addEventListener(EventType.PAUSE, () => {
  paused = true;
  setState('pause');
  revealInfo(0);
});

player.addEventListener(EventType.PLAY, () => {
  paused = false;
  setState(null);
  revealInfo(3);
});

player.addEventListener(EventType.BUFFERING, (event) => show(els.spinner, event.isBuffering));
player.addEventListener(EventType.SEEKING, () => {
  show(els.spinner, true);
  revealInfo(0);
});
player.addEventListener(EventType.SEEKED, (event) => {
  show(els.spinner, false);
  drawTime(event.currentMediaTime ?? player.getCurrentTimeSec());
  revealInfo(paused ? 0 : 4);
});
player.addEventListener(EventType.TIME_UPDATE, (event) => drawTime(event.currentMediaTime));

player.addEventListener(EventType.MEDIA_FINISHED, idle);
player.addEventListener(EventType.ERROR, () => {
  show(els.spinner, false);
  els.error.textContent = text('This video could not be played');
  show(els.error, true);
});

// Subtitles drawn the way the web player draws them.
const textStyle = new framework.messages.TextTrackStyle();
textStyle.backgroundColor = '#000000A0';
textStyle.foregroundColor = '#FBF5ECFF';
textStyle.fontFamily = 'Inter';
textStyle.fontScale = 1.1;
player.addEventListener(EventType.PLAYER_LOAD_COMPLETE, () => {
  try {
    player.getTextTracksManager().setTextTrackStyle(textStyle);
  } catch {
    /* the default style stays */
  }
});

idle();

const options = new framework.CastReceiverOptions();
options.customNamespaces = { [CAST_NAMESPACE]: framework.system.MessageType.JSON };
options.statusText = 'Klapz';
context.start(options);
