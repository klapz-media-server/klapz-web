import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useThemeMusicPreference } from '../../hooks/useThemeMusic';
import { LANGUAGES } from '../../i18n';
import { getStreamProtocol, setStreamProtocol } from '../../utils/streamProtocol';
import Select from '../Select/Select';
import SettingsSection from '../SettingsSection/SettingsSection';

/** Settings of this browser: the interface language, theme music, the streaming protocol. */
export default function PreferencesSettings() {
  const { t, i18n } = useTranslation();
  const [protocol, setProtocol] = useState(getStreamProtocol);
  const [themeMusic, setThemeMusic] = useThemeMusicPreference();

  return (
    <>
      <SettingsSection
        title={t('Language')}
        description={t('The language of the interface, kept in this browser. Titles and summaries come in the language of each library.')}
        aside={
          <Select
            align="end"
            label={t('Language')}
            options={LANGUAGES.map((lng) => ({ value: lng.code, label: lng.label }))}
            value={i18n.resolvedLanguage ?? 'en'}
            onChange={(code) => i18n.changeLanguage(code)}
          />
        }
      />
      <SettingsSection
        title={t('Theme music')}
        description={t("A series' theme song, played softly behind its pages, kept in this browser.")}
        aside={
          <Select
            align="end"
            label={t('Theme music')}
            options={[
              { value: true, label: t('On') },
              { value: false, label: t('Off') },
            ]}
            value={themeMusic}
            onChange={setThemeMusic}
          />
        }
      />
      <SettingsSection
        title={t('Streaming protocol')}
        description={t(
          'How the server sends a converted video, kept in this browser. DASH, recommended, sends H.264, HEVC, VP9 and AV1 video as it is and shows text subtitles as text. HLS sends only H.264 as it is, converting the rest, and burns subtitles into the picture. Applies from the next playback.',
        )}
        aside={
          <Select
            align="end"
            label={t('Streaming protocol')}
            options={[
              { value: 'DASH', label: 'DASH' },
              { value: 'HLS', label: 'HLS' },
            ]}
            value={protocol}
            onChange={(value) => {
              setStreamProtocol(value);
              setProtocol(value);
            }}
          />
        }
      />
    </>
  );
}
