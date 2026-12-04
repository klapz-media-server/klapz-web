import { formatNumber } from '../../utils/format';

/** The numbers picked from a list of their range rather than typed, by the step between two. */
const LISTED_NUMBERS = {
  'transcoder.h264.crf': 1,
  'transcoder.tone_mapping.desaturation': 0.5,
  'transcoder.tone_mapping.peak': 1,
  'analysis.concurrency.headers': 1,
  'analysis.concurrency.deep': 1,
  'analysis.concurrency.subtitles': 1,
  'analysis.concurrency.preview_thumbnails': 1,
};

/** The step of a number picked from a list, or null for one that is typed. */
export function listedStep(setting) {
  if (setting.kind !== 'INTEGER' && setting.kind !== 'DECIMAL') return null;
  return LISTED_NUMBERS[setting.key] ?? null;
}

/**
 * The options of a number picked from a list: each step of its range, `Automatic` first for an
 * optional one (value `''`), the value it holds kept even off the steps. `hint(n)` (from
 * `settingText`) names a landmark of the range.
 */
export function numberOptions(t, setting) {
  const step = listedStep(setting);
  const text = settingText(t, setting);
  const minimum = Number(setting.kind === 'DECIMAL' ? setting.decimalMinimum : setting.minimum);
  const maximum = Number(setting.kind === 'DECIMAL' ? setting.decimalMaximum : setting.maximum);
  const option = (n) => ({ value: String(n), label: formatNumber(n), hint: text.hint?.(n) ?? undefined });
  const numbers = [];
  // Counted in steps rather than added up, so 0.1 + 0.2 never strays off 0.3.
  for (let i = 0; minimum + i * step <= maximum + 1e-9; i += 1) {
    numbers.push(option(Math.round((minimum + i * step) * 1000) / 1000));
  }
  if (setting.value !== '' && !numbers.some((o) => o.value === setting.value)) {
    numbers.push(option(Number(setting.value)));
    numbers.sort((a, b) => Number(a.value) - Number(b.value));
  }
  return setting.optional ? [{ value: '', label: text.emptyLabel ?? t('Automatic') }, ...numbers] : numbers;
}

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
        hint: (n) => (n === 0 ? t('Off') : null),
      };
    case 'transcoder.tone_mapping.peak':
      return {
        title: t('Tone mapping peak'),
        description: t(
          "Signal peak override in multiples of 100 cd/m². 0 uses the peak from the file's metadata.",
        ),
        hint: (n) => (n === 0 ? t('From the file') : t('{{value}} cd/m²', { value: formatNumber(n * 100) })),
      };
    case 'transcoder.tone_mapping.parameter':
      return {
        title: t('Tone mapping parameter'),
        description: t(
          "Adjusts the chosen algorithm: contrast for reinhard (0.5 by default), the point below which colours stay unchanged for mobius (0.3), a factor applied before clipping for clip (1). Automatic uses the algorithm's default.",
        ),
        emptyLabel: t('Automatic'),
      };
    case 'transcoder.h264.crf':
      return {
        title: t('H.264 quality (CRF)'),
        description: t(
          'The picture quality the server aims for on every video it converts to H.264, from 0 (lossless) to 51 (coarsest). A lower number gives a sharper picture and uses more of the bandwidth, never beyond the bitrate of the quality the player asked for. With Automatic, each quality keeps its own factor, from 16 to 24. Applies from the next playback.',
        ),
        // Picked from a list (see `listedStep`), its landmarks named.
        emptyLabel: t('Automatic'),
        hint: (n) => ({ 0: t('Lossless'), 18: t('Visually lossless'), 51: t('Coarsest') })[n] ?? null,
      };
    case 'analysis.deep':
      return {
        title: t('Deep analysis'),
        description: t(
          'Reads every packet of each file once its headers are, to measure the bitrate of its tracks and its duration rather than trust what the file declares. It reads the whole file.',
        ),
      };
    case 'analysis.subtitles':
      return {
        title: t('Subtitle extraction'),
        description: t(
          'Extracts the subtitle tracks inside each file to files of their own, so they are served without reading the video. A copy of a file already done is not done again. It reads the whole file.',
        ),
      };
    case 'analysis.preview_thumbnails':
      return {
        title: t('Seeking thumbnails'),
        description: t(
          'Makes the pictures shown above the seek bar, one every two seconds of each video (BIF). A copy of a file already done is not done again. It decodes the whole video.',
        ),
      };
    case 'analysis.preview_thumbnails_key_frames_only':
      return {
        title: t('Key frames only'),
        description: t(
          'Draws the thumbnails from key frames only: several times faster, but fewer pictures, each the key frame nearest the time, which can be seconds away where key frames are far apart. Applies to thumbnails made from then on.',
        ),
      };
    case 'analysis.concurrency.headers':
      return { title: t('Quick analyses at once'), description: t('How many files have their headers read at the same time, over every library.') };
    case 'analysis.concurrency.deep':
      return { title: t('Deep analyses at once'), description: t('How many files are read in full at the same time, over every library.') };
    case 'analysis.concurrency.subtitles':
      return { title: t('Subtitle extractions at once'), description: t('How many files have their subtitles extracted at the same time, over every library.') };
    case 'analysis.concurrency.preview_thumbnails':
      return {
        title: t('Thumbnail generations at once'),
        description: t('How many videos have their seeking thumbnails made at the same time, over every library.'),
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

/**
 * What an integer setting's field holds, in canonical form: `''` for none when the setting
 * takes it, `undefined` when it is not a whole number within the setting's bounds.
 */
export function integerValue(setting, text) {
  const trimmed = text.trim();
  if (trimmed === '') return setting.optional ? '' : undefined;
  if (!/^-?\d+$/.test(trimmed)) return undefined;
  const number = BigInt(trimmed);
  if (setting.minimum != null && number < BigInt(setting.minimum)) return undefined;
  if (setting.maximum != null && number > BigInt(setting.maximum)) return undefined;
  return number.toString();
}

/**
 * What a DECIMAL setting's field holds, in canonical form: `''` for none when the setting
 * takes it, `undefined` when it is not a finite number within the optional bounds.
 */
export function decimalValue(setting, text) {
  const trimmed = text.trim();
  if (trimmed === '') return setting.optional ? '' : undefined;
  if (!/^-?(?:\d+|\d*\.\d+)$/.test(trimmed)) return undefined;
  const number = Number(trimmed);
  if (!Number.isFinite(number)) return undefined;
  if (setting.decimalMinimum != null && number < setting.decimalMinimum) return undefined;
  if (setting.decimalMaximum != null && number > setting.decimalMaximum) return undefined;
  return String(number);
}

/**
 * The tasks the analysis runs on each file, in the order it runs them: the setting turning each
 * on (`null` for the quick analysis, always made), those shaping how it is done, and the one
 * setting how many run at once.
 */
export const ANALYSIS_TASKS = [
  { id: 'headers', toggle: null, concurrency: 'analysis.concurrency.headers' },
  { id: 'deep', toggle: 'analysis.deep', concurrency: 'analysis.concurrency.deep' },
  { id: 'subtitles', toggle: 'analysis.subtitles', concurrency: 'analysis.concurrency.subtitles' },
  {
    id: 'preview_thumbnails',
    toggle: 'analysis.preview_thumbnails',
    options: ['analysis.preview_thumbnails_key_frames_only'],
    concurrency: 'analysis.concurrency.preview_thumbnails',
  },
];

/** The quick analysis has no setting of its own to describe it: it is always made. */
export function quickAnalysisText(t) {
  return {
    title: t('Quick analysis'),
    description: t(
      'Reads the headers of each file as soon as it is found, with its name, size and hashes: the file then shows its tracks and its duration, and plays without waiting. Always made.',
    ),
  };
}

/** Why the server refused a value, in the terms of the setting's kind. */
export function invalidText(t, setting) {
  if (setting.kind === 'ADDRESS') return t('The address must look like https://host:port, with nothing after it.');
  if (setting.kind === 'DECIMAL') return t('Enter a number in the allowed range, or leave it empty if the setting allows it.');
  if (setting.kind === 'INTEGER' && setting.minimum != null && setting.maximum != null) {
    const bounds = { minimum: setting.minimum, maximum: setting.maximum };
    return setting.optional
      ? t('Enter a whole number from {{minimum}} to {{maximum}}, or leave it empty.', bounds)
      : t('A whole number from {{minimum}} to {{maximum}}.', bounds);
  }
  return t('The server does not accept this value.');
}
