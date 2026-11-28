/**
 * A namespace's settings split into the ones always listed and the advanced ones, listed
 * under the Advanced toggle. Each keeps the API's order, so opening the toggle never
 * reorders the basic ones.
 */
export function splitSettings(settings) {
  return {
    basic: settings.filter((setting) => !setting.advanced),
    advanced: settings.filter((setting) => setting.advanced),
  };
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
