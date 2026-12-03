import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import { RUN_MEDIA_TASKS } from '../../graphql/mutations';
import Button from '../Button/Button';
import Dialog from '../Dialog/Dialog';
import styles from './MediaTasksDialog.module.css';

/** The work the server does on files in the background, as `ActivityKind` names it. */
const TASKS = [
  {
    kind: 'MEDIA_ANALYSIS',
    label: (t) => t('Analyze'),
    hint: (t) =>
      t('Read the tracks, codecs, durations and chapters again, then what they call for, as after a scan.'),
  },
  {
    kind: 'DEEP_ANALYSIS',
    label: (t) => t('Deep analysis'),
    hint: (t) => t('Read each file to its end to measure its bitrates and duration.'),
  },
  {
    kind: 'SUBTITLE_EXTRACTION',
    label: (t) => t('Extract subtitles'),
    hint: (t) => t('Copy the subtitle tracks inside each file to files of their own.'),
  },
  {
    kind: 'PREVIEW_THUMBNAILS',
    label: (t) => t('Generate preview thumbnails'),
    hint: (t) => t('Make the pictures shown while seeking.'),
  },
];

/**
 * Starts the server's background work on the files of `target` — a library, a film, an episode,
 * a season or a series: `{ id, title }`. Each task goes ahead of the queue, whatever the
 * library's settings say, and shows in the server's activity once its turn comes. For the
 * library's admins and the server's owners; the server refuses anyone else.
 */
export default function MediaTasksDialog({ target, onClose }) {
  const { t } = useTranslation();
  const [run] = useMutation(RUN_MEDIA_TASKS);
  // Per task: 'running', a number of files, or a refusal's text.
  const [results, setResults] = useState({});

  const close = () => {
    setResults({});
    onClose();
  };

  const start = async (kind) => {
    setResults((previous) => ({ ...previous, [kind]: 'running' }));
    let result;
    try {
      const { data } = await run({ variables: { input: { targetId: target.id, kinds: [kind] } } });
      const answer = data?.runMediaTasks;
      const refusal = answer?.userErrors?.[0]?.code;
      if (refusal === 'UNSUPPORTED_KIND') result = { error: t('This kind of library is not scanned.') };
      else if (refusal) result = { error: t('This no longer exists, or you may not change it.') };
      else result = { files: answer?.queuedFileCount ?? 0 };
    } catch (err) {
      result = { error: err.message };
    }
    setResults((previous) => ({ ...previous, [kind]: result }));
  };

  return (
    <Dialog
      open={!!target}
      onClose={close}
      title={t('Background tasks')}
      description={t(
        'For {{title}}. Each file’s work goes ahead of the queue and shows in the server’s activity when its turn comes; what was already made is kept.',
        { title: target?.title },
      )}
      actions={
        <Button variant="ghost" onClick={close}>
          {t('Close')}
        </Button>
      }
    >
      <ul className={styles.tasks}>
        {TASKS.map(({ kind, label, hint }) => {
          const result = results[kind];
          return (
            <li key={kind} className={styles.task}>
              <div className={styles.text}>
                <span className={styles.label}>{label(t)}</span>
                <span className={styles.hint}>{hint(t)}</span>
                {result?.files !== undefined && (
                  <span className={styles.done} role="status">
                    {result.files === 0
                      ? t('No file to work on.')
                      : t('Queued on {{count}} files', { count: result.files })}
                  </span>
                )}
                {result?.error && (
                  <span className={styles.failure} role="alert">
                    {result.error}
                  </span>
                )}
              </div>
              <Button size="sm" icon="play" loading={result === 'running'} onClick={() => start(kind)}>
                {t('Start')}
              </Button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
