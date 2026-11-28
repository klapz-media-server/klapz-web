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

/** Whether a setting has an effect given the current values of its namespace. */
export function settingApplies(setting, settings) {
  const ignoredBy = IGNORED_BY[setting.key];
  if (!ignoredBy) return true;
  const algorithm = settings.find((other) => other.key === 'transcoder.tone_mapping.algorithm');
  return !algorithm || !ignoredBy.includes(algorithm.value);
}

/**
 * Whether a DECIMAL draft is ready to send. Empty is allowed only when the setting
 * says so; otherwise the text must be a finite number inside the optional bounds.
 */
export function decimalDraftValid(setting, draft) {
  const text = draft.trim();
  if (text === '') return setting.allowsEmpty === true;
  if (!/^-?(?:\d+|\d*\.\d+)$/.test(text)) return false;
  const n = Number(text);
  if (!Number.isFinite(n)) return false;
  if (setting.decimalMinimum != null && n < setting.decimalMinimum) return false;
  if (setting.decimalMaximum != null && n > setting.decimalMaximum) return false;
  return true;
}

/** Value text to save for a DECIMAL draft, or null when it must not be sent. */
export function decimalCommitValue(setting, draft) {
  const text = draft.trim();
  if (text === setting.value) return null;
  if (!decimalDraftValid(setting, text)) return null;
  return text;
}
