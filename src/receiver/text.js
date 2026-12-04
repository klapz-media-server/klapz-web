/**
 * The receiver's few words, in the TV's language. Kept apart from the web client's i18n, which
 * would bring React and every string of the app onto the device.
 */
const FRENCH = {
  'Ready to cast': 'Prêt à diffuser',
  'This video could not be played': 'Cette vidéo n’a pas pu être lue',
};

const french = /^fr\b/i.test(globalThis.navigator?.language ?? '');

export function text(key) {
  return (french && FRENCH[key]) || key;
}
