/**
 * The title and explanation of a server setting, in the interface's language. A key the
 * client does not know yet shows as the server describes it, in English.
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
        description: t(
          'Convert HDR to SDR when a client cannot display HDR. On by default. Applies from the next playback.',
        ),
      };
    case 'transcoder.tone_mapping.algorithm':
      return {
        title: t('Tone mapping algorithm'),
        description: t('How HDR peaks are mapped to SDR. {{defaultValue}} recommended, as in Plex and Jellyfin.', {
          defaultValue: setting.defaultValue,
        }),
      };
    case 'transcoder.tone_mapping.range':
      return {
        title: t('Tone mapping range'),
        description: t("Output colour range after tone mapping. AUTO recommended; it keeps the input's range."),
      };
    case 'transcoder.tone_mapping.desaturation':
      return {
        title: t('Tone mapping desaturation'),
        description: t('Desaturate colours brighter than this level. 0 turns it off (recommended).'),
      };
    case 'transcoder.tone_mapping.peak':
      return {
        title: t('Tone mapping peak'),
        description: t(
          "Signal peak override in multiples of 100 cd/m². {{defaultValue}} (recommended) uses the peak from the file's metadata.",
          { defaultValue: setting.defaultValue },
        ),
      };
    case 'transcoder.tone_mapping.parameter':
      return {
        title: t('Tone mapping parameter'),
        description: t("Algorithm-specific tuning. Leave empty (recommended) to use the algorithm's own value."),
      };
    default:
      return { title: setting.key, description: setting.description };
  }
}

/** Why the server refused a value, in the terms of the setting's kind. */
export function invalidText(t, setting) {
  if (setting.kind === 'ADDRESS') return t('The address must look like https://host:port, with nothing after it.');
  if (setting.kind === 'DECIMAL') return t('Enter a number in the allowed range, or leave it empty if the setting allows it.');
  return t('The server does not accept this value.');
}
