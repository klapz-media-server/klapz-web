import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useServers } from '../../hooks/useServers';
import { useViewer } from '../../hooks/useViewer';
import Dropdown, { DropdownItem } from '../Dropdown/Dropdown';
import styles from './AccountMenu.module.css';

/** The account button of the top bar: who is signed in, on which server, settings, signing out. */
export default function AccountMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, signOut } = useViewer();
  const { active: server } = useServers();
  const label = user?.username ?? t('Account');

  const go = (close, path) => {
    close();
    navigate(path);
  };

  return (
    <Dropdown label={label} icon="person" align="end" buttonClassName={styles.button}>
      {(close) => (
        <>
          <div className={styles.identity}>
            <span className={styles.avatar} aria-hidden="true">
              {label.charAt(0).toUpperCase()}
            </span>
            <span className={styles.who}>
              <strong>{label}</strong>
              {server && (
                <span className={styles.server} title={server.url}>
                  {server.name}
                </span>
              )}
            </span>
          </div>
          <DropdownItem onClick={() => go(close, '/settings')}>{t('Settings')}</DropdownItem>
          <DropdownItem onClick={() => go(close, '/connect')}>{t('Change server')}</DropdownItem>
          <DropdownItem
            onClick={async () => {
              close();
              await signOut();
              navigate('/sign-in', { replace: true });
            }}
          >
            {t('Sign out')}
          </DropdownItem>
        </>
      )}
    </Dropdown>
  );
}
