import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import Button from '../../components/Button/Button';
import Icon from '../../components/Icon/Icon';
import { useLibraryDeletion } from '../../components/LibraryDeleteDialog/LibraryDeleteDialog';
import { LibraryForm } from '../../components/LibraryEditor/LibraryEditor';
import ScanButton from '../../components/ScanButton/ScanButton';
import SettingsSection from '../../components/SettingsSection/SettingsSection';
import { languageLabel } from '../../utils/format';
import { segment } from '../../utils/routes';
import LibraryAnalysisSettings from './LibraryAnalysisSettings';
import styles from './ServerPage.module.css';

export const LIBRARIES_PATH = '/servers/libraries';

/** The page of one library among the server's settings. */
export function libraryAdminPath(library) {
  return `${LIBRARIES_PATH}/${segment(library.id)}`;
}

export function libraryIcon(library) {
  if (library.kind === 'SHOW') return 'tv';
  if (library.kind === 'MOVIE') return 'movie';
  return 'grid';
}

/** What a library holds and in which language, in a line. */
export function LibraryMeta({ library }) {
  const { t } = useTranslation();
  const kind = library.kind === 'SHOW' ? t('Shows') : library.kind === 'MOVIE' ? t('Movies') : library.kind;
  return (
    <span className={styles.libraryMeta}>
      {kind} · {languageLabel(library.language)}
    </span>
  );
}

/** A part of a library's page: its title, a line on what it holds, then its content. */
function Group({ title, intro, children }) {
  return (
    <section className={styles.group}>
      {title && <h3 className={styles.sectionTitle}>{title}</h3>}
      {intro && <p className={styles.settingsIntro}>{intro}</p>}
      {children}
    </section>
  );
}

/** Deleting the library, confirmed in place: a first button asks, a second one deletes. */
function DeleteLibrary({ library }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { remove, loading } = useLibraryDeletion();
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState(null);

  const confirm = async () => {
    setFailure(null);
    const refused = await remove(library);
    if (refused) {
      setFailure(refused);
      return;
    }
    navigate(LIBRARIES_PATH, { state: { notice: t('{{title}} deleted.', { title: library.title }) } });
  };

  return (
    <SettingsSection
      title={t('Delete the library')}
      description={t(
        'Its items, collections and access rights are removed, and its playbacks stop. The files on disk stay where they are. This cannot be undone.',
      )}
      aside={
        !confirming && (
          <Button variant="danger" icon="trash" onClick={() => setConfirming(true)}>
            {t('Delete')}
          </Button>
        )
      }
    >
      {confirming && (
        <div className={styles.confirm} role="group" aria-label={t('Delete {{title}}?', { title: library.title })}>
          <span className={styles.confirmText}>{t('Delete {{title}}?', { title: library.title })}</span>
          <div className={styles.confirmActions}>
            <Button
              variant="ghost"
              disabled={loading}
              onClick={() => {
                setConfirming(false);
                setFailure(null);
              }}
            >
              {t('Cancel')}
            </Button>
            <Button variant="danger" icon="trash" loading={loading} onClick={confirm} autoFocus>
              {t('Delete')}
            </Button>
          </div>
        </div>
      )}
      {failure && (
        <p className={styles.settingFailure} role="alert">
          {failure}
        </p>
      )}
    </SettingsSection>
  );
}

/**
 * /servers/libraries/:id — one library, all on the page: its name, language and folders, its
 * scan, the analysis of its files, and deleting it.
 */
export default function LibraryPanel({ library }) {
  const { t } = useTranslation();
  const location = useLocation();
  // A library just created comes with the news that its folders are being scanned.
  const [notice, setNotice] = useState(location.state?.notice ?? null);
  const scannable = library.kind === 'MOVIE' || library.kind === 'SHOW';

  return (
    <>
      <div className={styles.libraryHead}>
        <span className={styles.libraryIcon}>
          <Icon name={libraryIcon(library)} size={20} />
        </span>
        <div className={styles.libraryInfo}>
          <h2 className={styles.panelTitle}>{library.title}</h2>
          <LibraryMeta library={library} />
        </div>
        {scannable && (
          <div className={styles.libraryActions}>
            <ScanButton libraryId={library.id} />
          </div>
        )}
      </div>

      {notice && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}

      <Group title={t('General')} intro={t('Its name, the language of its metadata, and the folders it scans.')}>
        <div className={styles.card}>
          <LibraryForm
            library={library}
            onSaved={(saved, { scanned }) =>
              setNotice(scanned ? t('{{title}} saved. Its folders are being scanned.', { title: saved.title }) : null)
            }
          />
        </div>
      </Group>

      <Group
        title={t('Analysis')}
        intro={t(
          'Each task follows the analysis settings of the server unless this library holds a value of its own. The quick analysis is always made. Each change is saved at once.',
        )}
      >
        <LibraryAnalysisSettings libraryId={library.id} />
      </Group>

      <Group title={t('Danger zone')}>
        <DeleteLibrary library={library} />
      </Group>
    </>
  );
}

/** /servers/libraries/new — a new library, created from the page; it then opens its own. */
export function NewLibraryPanel() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // The last library, just deleted, leaves its news here.
  const notice = useLocation().state?.notice;
  return (
    <>
      <h2 className={styles.panelTitle}>{t('New library')}</h2>
      {notice && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}
      <Group intro={t('A library lists the movies or shows of folders on the server. Users see the libraries you share with them.')}>
        <div className={styles.card}>
          <LibraryForm
            library={null}
            onSaved={(saved) =>
              navigate(libraryAdminPath(saved), {
                state: { notice: t('{{title}} saved. Its folders are being scanned.', { title: saved.title }) },
              })
            }
          />
        </div>
      </Group>
    </>
  );
}
