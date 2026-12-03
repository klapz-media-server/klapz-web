import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import Select from '../../components/Select/Select';
import SettingsSection from '../../components/SettingsSection/SettingsSection';
import Spinner from '../../components/Spinner/Spinner';
import { UPDATE_LIBRARY_SETTINGS } from '../../graphql/mutations';
import { LIBRARY_ANALYSIS_SETTINGS } from '../../graphql/queries';
import { SettingFailure, SettingKey } from './SettingParts';
import { invalidText, settingText } from './settingText';
import styles from './ServerPage.module.css';

const NAMESPACE = 'analysis';

/** Why the server refused a library's value, for a person. */
function refusalText(t, setting, error) {
  switch (error.code) {
    case 'INVALID_VALUE':
      return invalidText(t, setting);
    case 'SERVER_ONLY':
      return t('This setting belongs to the server alone: a library cannot hold a value of its own.');
    case 'LIBRARY_NOT_FOUND':
      return t('This library no longer exists, or you may not change it.');
    default:
      return error.message;
  }
}

/**
 * The value a library holds of a setting: none, following the server (`null`), or one of its
 * own. A setting that is not a switch can only be sent back to the server's.
 */
function LibrarySettingControl({ setting, label, disabled, onChange }) {
  const { t } = useTranslation();
  if (setting.kind !== 'BOOLEAN') return <code className={styles.settingKey}>{setting.value}</code>;
  return (
    <Select
      align="end"
      label={label}
      disabled={disabled}
      options={[
        { value: null, label: t('Automatic') },
        { value: 'true', label: t('On') },
        { value: 'false', label: t('Off') },
      ]}
      value={setting.isInherited ? null : setting.value}
      onChange={(value) => value !== (setting.isInherited ? null : setting.value) && onChange(value)}
    />
  );
}

/** One setting of the library: what it does, and the value it holds. */
function LibrarySettingRow({ libraryId, setting }) {
  const { t } = useTranslation();
  const [update, { loading }] = useMutation(UPDATE_LIBRARY_SETTINGS);
  const [failure, setFailure] = useState(null);
  const text = settingText(t, setting);

  const save = async (value) => {
    setFailure(null);
    try {
      const { data } = await update({
        variables: { input: { libraryId, settings: [{ key: setting.key, value }] }, namespace: NAMESPACE },
      });
      // One setting is sent at a time: whatever field the refusal names, it is this one's.
      const refused = data?.updateLibrarySettings.userErrors[0];
      if (refused) setFailure(refusalText(t, setting, refused));
    } catch (error) {
      setFailure(error.message);
    }
  };

  return (
    <SettingsSection
      title={text.title}
      info={<SettingKey setting={setting} />}
      description={text.description}
      aside={<LibrarySettingControl setting={setting} label={text.title} disabled={loading} onChange={save} />}
    >
      {failure && <SettingFailure>{failure}</SettingFailure>}
    </SettingsSection>
  );
}

/**
 * The analysis settings of one library, for the server's owners: each task follows the
 * server's setting unless the library holds a value of its own. Each change is saved at once.
 */
export default function LibraryAnalysisSettings({ libraryId }) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(LIBRARY_ANALYSIS_SETTINGS, {
    variables: { id: libraryId, namespace: NAMESPACE },
    fetchPolicy: 'cache-and-network',
  });
  const settings = data?.node?.settings?.nodes;

  if (loading && !settings) {
    return (
      <div className={styles.dialogLoading}>
        <Spinner />
      </div>
    );
  }
  if (error || !data?.node) {
    return (
      <SettingFailure>
        {error && !/not found/i.test(error.message) ? error.message : t('This library no longer exists, or you may not change it.')}
      </SettingFailure>
    );
  }
  if (settings.length === 0) return <p className={styles.denied}>{t('No setting here yet.')}</p>;
  return (
    <div className={styles.list}>
      {settings.map((setting) => (
        <LibrarySettingRow key={setting.key} libraryId={libraryId} setting={setting} />
      ))}
    </div>
  );
}
