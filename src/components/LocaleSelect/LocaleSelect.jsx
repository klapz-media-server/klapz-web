import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { LANGUAGES } from '../../graphql/queries';
import { locale as interfaceLocale } from '../../i18n';
import Select from '../Select/Select';

/** Undetermined, multiple, no linguistic content, uncoded: no language to show metadata in. */
const NOT_A_METADATA_LANGUAGE = new Set(['UND', 'MUL', 'ZXX', 'MIS']);

/**
 * The regional variants offered for a language, where the metadata of movies and shows differs
 * from one region to the next (titles, dubbing, ratings). `419` is Latin America.
 */
const VARIANTS = {
  EN: ['US', 'GB', 'CA', 'AU', 'NZ', 'IE'],
  FR: ['FR', 'CA', 'BE', 'CH'],
  ES: ['ES', 'MX', '419', 'AR'],
  PT: ['PT', 'BR'],
  DE: ['DE', 'AT', 'CH'],
  IT: ['IT', 'CH'],
  NL: ['NL', 'BE'],
  ZH: ['CN', 'TW', 'HK', 'SG'],
  AR: ['SA', 'EG', 'AE', 'MA'],
  SV: ['SE', 'FI'],
};

/** `{ language, region }` as the value of an option: `FR`, `FR-CA`. */
export function localeValue({ language, region }) {
  return region ? `${language}-${region}` : language;
}

/** The option's value back as `{ language, region }`; `region` is '' when there is none. */
export function parseLocaleValue(value) {
  const [language, region = ''] = value.split('-');
  return { language, region };
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A language, or a language of a region (`French (Canada)`), named in the interface's language. */
function localeName(names, language, region, english) {
  let name = null;
  try {
    name = names.of(region ? `${language.toLowerCase()}-${region}` : language.toLowerCase());
  } catch {
    // A code Intl does not read.
  }
  if (name) return capitalize(name);
  return region ? `${english ?? language} (${region})` : (english ?? language);
}

/**
 * The server's languages, each followed by its regional variants, sorted by name. `current`
 * (`{ language, region, name }`) stays offered even when it is not one a library would be
 * given, or before the list loads.
 */
function useLocaleOptions(current) {
  const { data } = useQuery(LANGUAGES);
  const uiLocale = interfaceLocale();
  return useMemo(() => {
    const names = new Intl.DisplayNames([uiLocale], { type: 'language', languageDisplay: 'standard', fallback: 'none' });
    const options = [];
    const add = (language, region, english) => {
      const value = localeValue({ language, region });
      // The tag (`fr-CA`) beside each name: what is typed to find it, as well as its name.
      const hint = region ? `${language.toLowerCase()}-${region}` : language.toLowerCase();
      if (!options.some((o) => o.value === value)) options.push({ value, label: localeName(names, language, region, english), hint });
    };
    for (const { name, description } of data?.__type?.enumValues ?? []) {
      if (NOT_A_METADATA_LANGUAGE.has(name) && name !== current.language) continue;
      add(name, '', description);
      for (const region of VARIANTS[name] ?? []) add(name, region, description);
    }
    add(current.language, '', current.name);
    if (current.region) add(current.language, current.region, current.name);
    const collator = new Intl.Collator(uiLocale);
    return options.sort((a, b) => collator.compare(a.label, b.label));
  }, [data, uiLocale, current.language, current.region, current.name]);
}

/**
 * The language a library's metadata comes in, with its region when it has one, as a single
 * searchable choice: `French`, `French (Canada)`, `Spanish (Latin America)`. `value` and
 * `onChange` deal in `{ language, region }`; `current` is the library's, offered even if no
 * longer listed. `id` ties it to its `<label>`.
 */
export default function LocaleSelect({ id, value, current, invalid, errorId, onChange }) {
  const options = useLocaleOptions(current);
  return (
    <Select
      id={id}
      options={options}
      value={localeValue(value)}
      invalid={invalid}
      errorId={errorId}
      onChange={(next) => onChange(parseLocaleValue(next))}
    />
  );
}
