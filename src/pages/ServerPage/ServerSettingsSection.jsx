import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import Button from '../../components/Button/Button';
import Dropdown, { DropdownItem } from '../../components/Dropdown/Dropdown';
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage';
import SegmentedControl from '../../components/SegmentedControl/SegmentedControl';
import SettingsSection from '../../components/SettingsSection/SettingsSection';
import Spinner from '../../components/Spinner/Spinner';
import TextField from '../../components/TextField/TextField';
import { UPDATE_SERVER_SETTINGS } from '../../graphql/mutations';
import { SERVER_SETTINGS } from '../../graphql/queries';
import { formatDate } from '../../utils/format';
import { decimalCommitValue, splitSettings } from './serverSettings';
import { invalidText, recommendedLabel, settingText } from './settingText';
import styles from './ServerPage.module.css';

/** The control a setting's kind calls for. `onChange` receives the new value as text. */
function SettingControl({ setting, label, disabled, onChange }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(setting.value);
  const [localError, setLocalError] = useState(null);
  const [custom, setCustom] = useState(setting.value !== '');
  useEffect(() => {
    setDraft(setting.value);
    setLocalError(null);
    setCustom(setting.value !== '');
  }, [setting.value]);

  if (setting.kind === 'BOOLEAN') {
    return (
      <SegmentedControl
        label={label}
        disabled={disabled}
        options={[
          { value: 'false', label: t('Off') },
          { value: 'true', label: t('On'), tone: 'accent' },
        ]}
        value={setting.value}
        onChange={onChange}
      />
    );
  }
  if (setting.kind === 'ADDRESS') {
    // Emptied, the address goes back to its default: none.
    const commit = () => draft.trim() !== setting.value && onChange(draft.trim() || null);
    return (
      <TextField
        aria-label={label}
        className={styles.settingAddress}
        type="url"
        inputMode="url"
        spellCheck={false}
        placeholder="https://media.example.com"
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    );
  }
  if (setting.kind === 'INTEGER') {
    const commit = () => draft.trim() !== setting.value && onChange(draft);
    return (
      <TextField
        aria-label={label}
        type="number"
        inputMode="numeric"
        min={setting.minimum ?? undefined}
        max={setting.maximum ?? undefined}
        value={draft}
        disabled={disabled}
        hint={t('From {{minimum}} to {{maximum}}', { minimum: setting.minimum, maximum: setting.maximum })}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    );
  }
  if (setting.kind === 'DECIMAL') {
    const commit = () => {
      // With Custom chosen, an empty field is a value still to type, not Automatic.
      if (setting.allowsEmpty && draft.trim() === '') return;
      const next = decimalCommitValue(setting, draft);
      if (next === null) {
        if (draft.trim() !== setting.value) {
          setLocalError(invalidText(t, setting));
          setDraft(setting.value);
        }
        return;
      }
      setLocalError(null);
      onChange(next);
    };
    const hint =
      setting.decimalMinimum != null && setting.decimalMaximum != null
        ? t('From {{minimum}} to {{maximum}}', { minimum: setting.decimalMinimum, maximum: setting.decimalMaximum })
        : undefined;
    const field = (
      <TextField
        aria-label={label}
        className={styles.settingDecimal}
        type="number"
        inputMode="decimal"
        step="any"
        min={setting.decimalMinimum ?? undefined}
        max={setting.decimalMaximum ?? undefined}
        value={draft}
        disabled={disabled}
        hint={hint}
        error={localError}
        autoFocus={setting.allowsEmpty && setting.value === ''}
        onChange={(e) => {
          setLocalError(null);
          setDraft(e.target.value);
        }}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    );
    if (!setting.allowsEmpty) return field;
    return (
      <div className={styles.settingOptional}>
        <SegmentedControl
          label={label}
          disabled={disabled}
          options={[
            { value: 'auto', label: recommendedLabel(t, { ...setting, defaultValue: '' }) },
            { value: 'custom', label: t('Custom'), tone: 'accent' },
          ]}
          value={custom ? 'custom' : 'auto'}
          onChange={(mode) => {
            setLocalError(null);
            if (mode === 'custom') {
              setCustom(true);
            } else if (setting.value === '') {
              setCustom(false);
              setDraft('');
            } else {
              onChange('');
            }
          }}
        />
        {custom && field}
      </div>
    );
  }
  return (
    <Dropdown label={setting.value} align="end" buttonClassName={styles.settingChoice}>
      {(close) =>
        setting.choices.map((choice) => (
          <DropdownItem
            key={choice}
            active={choice === setting.value}
            disabled={disabled}
            onClick={() => {
              close();
              if (choice !== setting.value) onChange(choice);
            }}
          >
            {choice}
            {choice === setting.defaultValue && <span className={styles.settingDefault}>{t('default')}</span>}
          </DropdownItem>
        ))
      }
    </Dropdown>
  );
}

/** One setting: what it does, its control, and whether an owner moved it off its default. */
function SettingRow({ setting }) {
  const { t } = useTranslation();
  const [update, { loading }] = useMutation(UPDATE_SERVER_SETTINGS);
  const [failure, setFailure] = useState(null);
  const text = settingText(t, setting);

  const save = async (value) => {
    setFailure(null);
    try {
      const { data } = await update({ variables: { input: { settings: [{ key: setting.key, value }] } } });
      const refused = data?.updateServerSettings.userErrors[0];
      if (refused) setFailure(refused.code === 'INVALID_VALUE' ? invalidText(t, setting) : refused.message);
    } catch (error) {
      setFailure(error.message);
    }
  };

  return (
    <SettingsSection
      title={text.title}
      description={text.description}
      aside={<SettingControl setting={setting} label={text.title} disabled={loading} onChange={save} />}
    >
      <div className={styles.settingFoot}>
        <code className={styles.settingKey}>{setting.key}</code>
        <span>{t('Recommended: {{value}}', { value: recommendedLabel(t, setting) })}</span>
        {setting.isDefault ? (
          <span>{t('Default value')}</span>
        ) : (
          <>
            <span>
              {setting.updatedBy
                ? t('Changed by {{username}} on {{date}}', { username: setting.updatedBy.username, date: formatDate(setting.updatedAt) })
                : t('Changed on {{date}}', { date: formatDate(setting.updatedAt) })}
            </span>
            {setting.value !== setting.defaultValue && (
              <Button size="sm" variant="ghost" icon="replay" disabled={loading} onClick={() => save(null)}>
                {setting.defaultValue === '' ? t('Clear') : t('Back to {{value}}', { value: recommendedLabel(t, setting) })}
              </Button>
            )}
          </>
        )}
      </div>
      {failure && (
        <p className={styles.message} role="alert">
          {failure}
        </p>
      )}
    </SettingsSection>
  );
}

/**
 * The settings of one namespace of the server (`transcoder`…), each saved as soon as it
 * changes. They apply from the next use of what they tune, without a restart.
 */
export default function ServerSettingsSection({ namespace, intro }) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(SERVER_SETTINGS, { variables: { namespace } });
  const [showAdvanced, setShowAdvanced] = useState(false);

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorMessage error={error} onRetry={() => refetch()} />;
  const settings = data.server.settings.nodes;
  const { basic, advanced } = splitSettings(settings);
  return (
    <div>
      {intro && <p className={styles.settingsIntro}>{intro}</p>}
      {settings.length === 0 ? (
        <p className={styles.denied}>{t('No setting here yet.')}</p>
      ) : (
        <>
          <div className={styles.list}>
            {basic.map((setting) => (
              <SettingRow key={setting.key} setting={setting} />
            ))}
          </div>
          {advanced.length > 0 && (
            <div className={styles.advancedToggle}>
              <Button
                size="sm"
                variant="ghost"
                icon="chevronDown"
                aria-pressed={showAdvanced}
                onClick={() => setShowAdvanced((open) => !open)}
              >
                {t('Advanced')}
              </Button>
            </div>
          )}
          {showAdvanced && (
            <div className={[styles.list, styles.advancedList].join(' ')}>
              {advanced.map((setting) => (
                <SettingRow key={setting.key} setting={setting} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
