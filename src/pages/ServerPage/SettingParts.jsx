import { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/Icon/Icon';
import InfoTip from '../../components/InfoTip/InfoTip';
import SegmentedControl from '../../components/SegmentedControl/SegmentedControl';
import Select from '../../components/Select/Select';
import SettingsSection from '../../components/SettingsSection/SettingsSection';
import TextField from '../../components/TextField/TextField';
import { UPDATE_SERVER_SETTINGS } from '../../graphql/mutations';
import { decimalValue, integerValue, invalidText, listedStep, numberOptions, recommendedLabel, settingText } from './settingText';
import styles from './ServerPage.module.css';

/**
 * The control a setting's kind calls for. `onChange` receives the new value as text; `error`
 * shows under a field the owner types in, where the value refused is. A setting the server was
 * started with (`readOnly`) shows its value, and takes no change.
 */
export function SettingControl({ setting, label, disabled: busy, error, onChange }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(setting.value);
  const [custom, setCustom] = useState(setting.value !== '');
  useEffect(() => {
    setDraft(setting.value);
    setCustom(setting.value !== '');
  }, [setting.value]);
  const disabled = busy || setting.readOnly;

  if (setting.readOnly && setting.kind === 'CHOICE') {
    return <span className={styles.settingFixed}>{setting.value}</span>;
  }

  if (setting.kind === 'BOOLEAN') {
    return (
      <Select
        align="end"
        label={label}
        disabled={disabled}
        options={[
          { value: 'true', label: t('On') },
          { value: 'false', label: t('Off') },
        ]}
        value={setting.value}
        onChange={(value) => value !== setting.value && onChange(value)}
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
        error={error}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    );
  }
  if (listedStep(setting)) {
    // Each step of its range in a list, after Automatic for an optional one: picking Automatic
    // goes back to the default, none.
    return (
      <Select
        align="end"
        label={label}
        options={numberOptions(t, setting)}
        value={setting.value}
        disabled={disabled}
        onChange={(value) => value !== setting.value && onChange(value === '' ? null : value)}
      />
    );
  }
  if (setting.kind === 'INTEGER') {
    // A browser's number field reads what it cannot parse as empty, which an optional setting
    // would take for "automatic": the field stays text, and `useSaveSetting` checks it. Emptied,
    // an optional setting goes back to its default, none.
    const commit = () => onChange(draft.trim() === '' && setting.optional ? null : draft);
    const bounds = { minimum: setting.minimum, maximum: setting.maximum };
    return (
      <TextField
        aria-label={label}
        className={styles.settingNumber}
        inputMode="numeric"
        placeholder={setting.optional ? t('Automatic') : undefined}
        value={draft}
        disabled={disabled}
        error={error}
        hint={t('From {{minimum}} to {{maximum}}', bounds)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    );
  }
  if (setting.kind === 'DECIMAL') {
    // Same as INTEGER: text with a decimal keyboard, checked by `useSaveSetting`. With Custom
    // chosen, an empty field is a value still to type, not Automatic — nothing is sent.
    const commit = () => {
      if (setting.optional && draft.trim() === '') return;
      onChange(draft);
    };
    const hint =
      setting.decimalMinimum != null && setting.decimalMaximum != null
        ? t('From {{minimum}} to {{maximum}}', { minimum: setting.decimalMinimum, maximum: setting.decimalMaximum })
        : undefined;
    const field = (
      <TextField
        aria-label={label}
        className={styles.settingDecimal}
        inputMode="decimal"
        value={draft}
        disabled={disabled}
        hint={hint}
        error={error}
        autoFocus={setting.optional && setting.value === ''}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    );
    if (!setting.optional) return field;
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
    <Select
      align="end"
      label={label}
      options={setting.choices.map((choice) => ({ value: choice, label: choice }))}
      value={setting.value}
      disabled={disabled}
      onChange={(choice) => choice !== setting.value && onChange(choice)}
    />
  );
}

/** Whether a setting's kind has a field to type in, under which a refusal shows. */
export const typed = (setting) =>
  !listedStep(setting) && (setting.kind === 'INTEGER' || setting.kind === 'ADDRESS' || setting.kind === 'DECIMAL');

/**
 * Saving one server setting: `save(value)`, `null` going back to its default. A refusal
 * becomes `failure`, in the terms of the setting.
 */
export function useSaveSetting(setting) {
  const { t } = useTranslation();
  const [update, { loading }] = useMutation(UPDATE_SERVER_SETTINGS);
  const [failure, setFailure] = useState(null);

  const save = async (asked) => {
    setFailure(null);
    let value = asked;
    if (setting.kind === 'INTEGER' && value !== null) {
      // Refused here rather than by the server, and sent as the server would store it.
      value = integerValue(setting, value);
      if (value === undefined) return setFailure(invalidText(t, setting));
    }
    if (setting.kind === 'DECIMAL' && value !== null) {
      value = decimalValue(setting, value);
      if (value === undefined) return setFailure(invalidText(t, setting));
    }
    if (setting.readOnly || value === setting.value || (value === null && setting.isDefault)) return;
    try {
      const { data } = await update({ variables: { input: { settings: [{ key: setting.key, value }] } } });
      // One setting is sent at a time: whatever field the refusal names, it is this one's.
      const refused = data?.updateServerSettings.userErrors[0];
      if (refused) setFailure(refusalText(t, setting, refused));
    } catch (error) {
      setFailure(error.message);
    }
  };
  return { save, saving: loading, failure };
}

/** Why the server refused a server setting's value, for a person. */
function refusalText(t, setting, refused) {
  switch (refused.code) {
    case 'INVALID_VALUE':
      return invalidText(t, setting);
    case 'READ_ONLY':
      return readOnlyText(t, setting);
    default:
      return refused.message;
  }
}

/** That the server was started with a setting's value, and where it comes from. */
function readOnlyText(t, setting) {
  return t('Set by the server in {{variable}}: change it there and restart the server.', { variable: setting.environmentVariable });
}

/** That a setting is set by the server, which no owner changes from here. */
function ReadOnlyNote({ setting }) {
  const { t } = useTranslation();
  return (
    <span className={styles.settingReadOnly}>
      <Icon name="lock" size={14} />
      {readOnlyText(t, setting)}
    </span>
  );
}

/** The key of a setting, behind an "i" beside its title. */
export function SettingKey({ setting }) {
  const { t } = useTranslation();
  return <InfoTip label={t('Key of the setting')}>{setting.key}</InfoTip>;
}

/** Under a setting the server was started with: where its value comes from. Nothing otherwise. */
export function SettingFoot({ setting }) {
  if (!setting.readOnly) return null;
  return (
    <div className={styles.settingFoot}>
      <ReadOnlyNote setting={setting} />
    </div>
  );
}

/** A refusal shown under a whole setting, for a control that has no field of its own. */
export function SettingFailure({ children }) {
  if (!children) return null;
  return (
    <p className={styles.settingFailure} role="alert">
      {children}
    </p>
  );
}

/** One setting: what it does, its control, and whether an owner moved it off its default. */
export function SettingRow({ setting }) {
  const { t } = useTranslation();
  const { save, saving, failure } = useSaveSetting(setting);
  const text = settingText(t, setting);

  return (
    <SettingsSection
      title={text.title}
      info={<SettingKey setting={setting} />}
      description={text.description}
      aside={
        <SettingControl setting={setting} label={text.title} disabled={saving} error={typed(setting) ? failure : null} onChange={save} />
      }
    >
      {setting.readOnly && <SettingFoot setting={setting} />}
      {!typed(setting) && failure && <SettingFailure>{failure}</SettingFailure>}
    </SettingsSection>
  );
}
