/**
 * A namespace's settings split into the ones always listed and the advanced ones, listed
 * under the Advanced toggle. Each keeps the API's order, so opening the toggle never
 * reorders the basic ones.
 */
export function splitSettings(settings) {
  const shown = settings.filter((setting) => settingApplies(setting, settings));
  return {
    basic: shown.filter((setting) => !setting.advanced),
    advanced: shown.filter((setting) => setting.advanced),
  };
}

/**
 * Tone-mapping algorithms that ignore a setting: the patched ffmpeg's hable and bt2390
 * take no parameter, and the server passes no peak to bt2390 (a lower one turns its
 * highlights black).
 */
const IGNORED_BY = {
  'transcoder.tone_mapping.parameter': ['hable', 'bt2390'],
  'transcoder.tone_mapping.peak': ['bt2390'],
};

/** The switch turning tone mapping on: off, every other setting of tone mapping is moot. */
const TONE_MAPPING = 'transcoder.tone_mapping.enabled';

/** Whether a setting has an effect given the current values of its namespace. */
export function settingApplies(setting, settings) {
  if (setting.key.startsWith('transcoder.tone_mapping.') && setting.key !== TONE_MAPPING) {
    const toneMapping = settings.find((other) => other.key === TONE_MAPPING);
    if (toneMapping?.value === 'false') return false;
  }
  const ignoredBy = IGNORED_BY[setting.key];
  if (!ignoredBy) return true;
  const algorithm = settings.find((other) => other.key === 'transcoder.tone_mapping.algorithm');
  return !algorithm || !ignoredBy.includes(algorithm.value);
}
