import { useId } from 'react';
import Icon from '../Icon/Icon';
import styles from './InfoTip.module.css';

/**
 * A small "i" that shows `children` in a tooltip, on hover or keyboard focus. `label` names the
 * button for who cannot see the icon.
 */
export default function InfoTip({ label, children }) {
  const id = useId();
  return (
    <span className={styles.root}>
      <button type="button" className={styles.button} aria-label={label} aria-describedby={id}>
        <Icon name="info" size={15} />
      </button>
      <span id={id} role="tooltip" className={styles.tip}>
        {children}
      </span>
    </span>
  );
}
