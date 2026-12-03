import { Children } from 'react';
import styles from './SettingsSection.module.css';

/**
 * A block of the settings page: its title with its control (`aside`) on the right, then its
 * explanation across the whole width, then what else it holds. On a phone, the control goes
 * under the title. `info` sits beside the title (an `InfoTip`).
 */
export default function SettingsSection({ title, info, description, children, aside }) {
  // `null`, `false` and empty children leave no empty body behind.
  const content = Children.toArray(children);
  return (
    <section className={styles.section}>
      <header className={styles.head}>
        <h2 className={styles.title}>
          {title}
          {info}
        </h2>
        {aside && <div className={styles.aside}>{aside}</div>}
        {description && <p className={styles.description}>{description}</p>}
      </header>
      {content.length > 0 && <div className={styles.body}>{content}</div>}
    </section>
  );
}
