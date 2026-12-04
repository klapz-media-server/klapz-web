/**
 * The Google Cast sender, loaded once and followed as a small external store.
 *
 * Casting opens Klapz's own receiver (`receiver.html`), registered with Google under the
 * application id `VITE_CAST_APP_ID`. Without one, or outside a Chromium browser on a secure page
 * (HTTPS or localhost), where the sender does not exist, the state stays `UNAVAILABLE` and no
 * cast button shows.
 *
 * The state is `{ status, deviceName, capabilities }`: `status` is `UNAVAILABLE`, or the
 * framework's `NO_DEVICES_AVAILABLE`, `NOT_CONNECTED`, `CONNECTING`, `CONNECTED`;
 * `capabilities` what the connected device decodes, as its receiver reports it
 * (`cast/protocol.js`), null until it has.
 */
import { CAST_NAMESPACE } from './protocol';

const SDK_URL = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
const APP_ID = import.meta.env.VITE_CAST_APP_ID || null;

const UNAVAILABLE = Object.freeze({ status: 'UNAVAILABLE', deviceName: null, capabilities: null });

let state = UNAVAILABLE;
let loading = null;
const listeners = new Set();

function set(patch) {
  const next = { ...state, ...patch };
  if (Object.keys(next).every((key) => next[key] === state[key])) return;
  state = next;
  for (const listener of listeners) listener();
}

export function subscribeCast(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getCastState() {
  return state;
}

function framework() {
  return window.cast?.framework ?? null;
}

/** The connected session, or null. */
export function currentCastSession() {
  return framework()?.CastContext.getInstance().getCurrentSession() ?? null;
}

/** Listens to the receiver of a new session and asks it what its device decodes. */
function greet(session) {
  session.addMessageListener(CAST_NAMESPACE, (_namespace, raw) => {
    let message;
    try {
      message = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      return;
    }
    if (message?.type === 'CAPABILITIES' && message.capabilities && currentCastSession() === session) {
      set({ capabilities: message.capabilities });
    }
  });
  session.sendMessage(CAST_NAMESPACE, { type: 'GET_CAPABILITIES' }).catch(() => {});
}

function follow() {
  const fw = framework();
  const context = fw.CastContext.getInstance();
  context.setOptions({
    receiverApplicationId: APP_ID,
    // A page of this site that opens while a session runs joins it.
    autoJoinPolicy: window.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED,
  });
  const read = () => {
    const status = context.getCastState();
    const session = status === fw.CastState.CONNECTED ? context.getCurrentSession() : null;
    set({
      status,
      deviceName: session?.getCastDevice()?.friendlyName ?? null,
      ...(session ? {} : { capabilities: null }),
    });
  };
  context.addEventListener(fw.CastContextEventType.CAST_STATE_CHANGED, read);
  context.addEventListener(fw.CastContextEventType.SESSION_STATE_CHANGED, (event) => {
    if (event.sessionState === fw.SessionState.SESSION_STARTED || event.sessionState === fw.SessionState.SESSION_RESUMED) {
      set({ capabilities: null });
      greet(event.session);
    }
    read();
  });
  const joined = context.getCurrentSession();
  if (joined) greet(joined);
  read();
}

/** Loads the sender once, on a page that can cast. */
export function loadCast() {
  if (loading) return loading;
  const capable = !!APP_ID && typeof window !== 'undefined' && window.isSecureContext && !!window.chrome;
  if (!capable) {
    loading = Promise.resolve(false);
    return loading;
  }
  loading = new Promise((resolve) => {
    window.__onGCastApiAvailable = (available) => {
      if (available && framework()) {
        try {
          follow();
        } catch {
          available = false;
        }
      }
      resolve(!!available);
    };
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.async = true;
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  return loading;
}

/** Opens the browser's list of devices; resolves once one is chosen, rejects when dismissed. */
export function requestCastSession() {
  return framework()?.CastContext.getInstance().requestSession() ?? Promise.reject(new Error('cast unavailable'));
}

/** Ends the session, stopping what the device plays. */
export function endCastSession() {
  framework()?.CastContext.getInstance().endCurrentSession(true);
}
