import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../Button/Button';
import TextField from '../TextField/TextField';
import styles from './CopyField.module.css';

/** A read-only value with a button that copies it; `multiline` for a snippet. */
export default function CopyField({ label, value, multiline = false }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      /* the field stays selectable */
    }
  };
  const button = (
    <Button icon={copied ? 'check' : 'share'} onClick={copy}>
      {copied ? t('Copied') : t('Copy')}
    </Button>
  );
  if (multiline) {
    return (
      <div className={styles.snippet}>
        <div className={styles.snippetHead}>
          <span className={styles.label}>{label}</span>
          {button}
        </div>
        <pre className={styles.code} tabIndex={0}>
          {value}
        </pre>
      </div>
    );
  }
  return (
    <div className={styles.row}>
      <TextField className={styles.grow} label={label} readOnly value={value} onFocus={(e) => e.target.select()} />
      {button}
    </div>
  );
}
