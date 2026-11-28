/**
 * The title and explanation of a server setting, in the interface's language. A key the
 * client does not know yet shows as the server describes it, in English.
 *
 * Recommended values are not stated here: the settings page shows them from
 * `setting.defaultValue` (see `recommendedLabel`).
 */
export function settingText(t, setting) {
  switch (setting.key) {
    case 'general.public_url':
      return {
        title: t('Public address'),
        description: t(
          'The address the server is reached at from outside your network, such as a domain or a tunnel leading to it. Leave it empty if the server is only used at home.',
        ),
      };
    case 'transcoder.h264.preset':
      return {
        title: t('H.264 encoding preset'),
        description: t(
          'How hard the server works on every video it converts to H.264. A slower preset gives a sharper or smaller picture at the same bitrate but uses more processor time; too slow a one cannot keep up with playback. Applies from the next playback.',
        ),
      };
    case 'transcoder.tone_mapping.enabled':
      return {
        title: t('HDR tone mapping'),
        description: t('Convert HDR to SDR when a client cannot display HDR. Applies from the next playback.'),
      };
    case 'transcoder.tone_mapping.algorithm':
      return {
        title: t('Tone mapping algorithm'),
        description: t('How HDR peaks are mapped to SDR.'),
      };
    case 'transcoder.tone_mapping.range':
      return {
        title: t('Tone mapping range'),
        description: t("Output colour range after tone mapping. AUTO keeps the input's range."),
      };
    case 'transcoder.tone_mapping.desaturation':
      return {
        title: t('Tone mapping desaturation'),
        description: t('Desaturate colours brighter than this level. 0 turns it off.'),
      };
    case 'transcoder.tone_mapping.peak':
      return {
        title: t('Tone mapping peak'),
        description: t(
          "Signal peak override in multiples of 100 cd/m². 0 uses the peak from the file's metadata.",
        ),
      };
    case 'transcoder.tone_mapping.parameter':
      return {
        title: t('Tone mapping parameter'),
        description: t(
          "Adjusts the chosen algorithm: contrast for reinhard (0.5 by default), the point below which colours stay unchanged for mobius (0.3), a factor applied before clipping for clip (1). No effect with hable and bt2390. Leave empty to use the algorithm's default.",
        ),
        emptyLabel: t('Automatic'),
      };
    default:
      return { title: setting.key, description: setting.description };
  }
}

/**
 * How to show a setting's recommended value (`defaultValue` from the API). CHOICE uses
 * the choice text; BOOLEAN uses On/Off; an empty string uses the setting's own name for
 * it when it has one (what empty means for it), else "empty".
 */
export function recommendedLabel(t, setting) {
  const value = setting.defaultValue ?? '';
  if (setting.kind === 'BOOLEAN') return value === 'true' ? t('On') : t('Off');
  if (value === '') return settingText(t, setting).emptyLabel ?? t('empty');
  return value;
}

/** Why the server refused a value, in the terms of the setting's kind. */
export function invalidText(t, setting) {
  if (setting.kind === 'ADDRESS') return t('The address must look like https://host:port, with nothing after it.');
  if (setting.kind === 'DECIMAL') return t('Enter a number in the allowed range, or leave it empty if the setting allows it.');
  return t('The server does not accept this value.');
}
