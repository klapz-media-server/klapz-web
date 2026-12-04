import { useEffect, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { BACKGROUND_TASKS } from '../../graphql/queries';
import { analysisStage } from '../../utils/analysis';
import { episodeCode, formatClock, parseDateTime } from '../../utils/format';
import { itemPath, libraryPath } from '../../utils/routes';
import EmptyState from '../EmptyState/EmptyState';
import ErrorMessage from '../ErrorMessage/ErrorMessage';
import Icon from '../Icon/Icon';
import styles from './BackgroundTasks.module.css';

/**
 * How often the list is asked again. Reading a file's headers takes a fraction of a second, so
 * the briefest come and go unseen; the list is for what lasts.
 */
const POLL_MS = 2000;

/** Each `ActivityKind`, as the list names it. */
const KINDS = {
  MEDIA_ANALYSIS: { icon: 'info', label: (t) => t('Media analysis') },
  DEEP_ANALYSIS: { icon: 'activity', label: (t) => t('Deep analysis') },
  SUBTITLE_EXTRACTION: { icon: 'subtitles', label: (t) => t('Subtitle extraction') },
  PREVIEW_THUMBNAILS: { icon: 'grid', label: (t) => t('Preview thumbnail generation') },
};

/** The clock, ticking each second while something runs: how long each has run moves between two polls. */
function useNow(running) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}

/** `Solo Leveling — S1 · E3 The Third`, or a film's title. */
function itemLabel(item) {
  if (item.__typename !== 'Episode') return item.title;
  const episode = [episodeCode(item.season?.number, item.number), item.title].filter(Boolean).join(' ');
  return [item.show?.title, episode].filter(Boolean).join(' — ');
}

/**
 * A library being scanned, or whose files are being read after a scan: how far the reading is,
 * since the files it found are read in two rounds, headers first, then packets.
 */
function LibraryRow({ library }) {
  const { t } = useTranslation();
  const stage = library.scanning ? null : analysisStage(library.analysis);
  let label = t('Library scan');
  if (stage?.round === 'headers') label = t('Reading files… {{done}}/{{total}}', { done: stage.done, total: stage.total });
  else if (stage?.round === 'packets') label = t('Measuring files… {{done}}/{{total}}', { done: stage.done, total: stage.total });
  return (
    <li className={styles.row}>
      <span className={styles.icon} aria-hidden="true">
        <Icon name="folder" size={16} />
      </span>
      <div className={styles.what}>
        <span className={styles.kind}>{label}</span>
        <Link to={libraryPath(library.id)} className={styles.title}>
          {library.title}
        </Link>
        {stage && (
          <div
            className={styles.progress}
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={stage.total}
            aria-valuenow={stage.done}
          >
            <div className={styles.fill} style={{ width: `${(stage.done / stage.total) * 100}%` }} />
          </div>
        )}
      </div>
      {library.scanning && <span className={styles.elapsed}>{t('Scanning…')}</span>}
    </li>
  );
}

function TaskRow({ activity, now }) {
  const { t } = useTranslation();
  const kind = KINDS[activity.kind];
  const startedAt = parseDateTime(activity.startedAt)?.getTime();
  const { item, file, library } = activity;
  return (
    <li className={styles.row}>
      <span className={styles.icon} aria-hidden="true">
        <Icon name={kind?.icon ?? 'settings'} size={16} />
      </span>
      <div className={styles.what}>
        <span className={styles.kind}>{kind ? kind.label(t) : activity.kind}</span>
        {item ? (
          <Link to={itemPath(item)} className={styles.title}>
            {itemLabel(item)}
          </Link>
        ) : (
          <span className={styles.title}>{t('Removed from the library')}</span>
        )}
        <span className={styles.sub}>{[library?.title, file?.filename].filter(Boolean).join(' · ')}</span>
      </div>
      {startedAt && (
        <span className={styles.elapsed} title={t('Running for')}>
          {formatClock(Math.max(0, now - startedAt) / 1000)}
        </span>
      )}
    </li>
  );
}

/**
 * What the server is doing in the background, for those who administer the libraries concerned:
 * the libraries being scanned or read, then the work on each file — media analysis, deep
 * analysis, subtitle extraction, preview thumbnails. Each shows while it runs and goes once it
 * ends. Asked again every few seconds while the page is visible.
 */
export default function BackgroundTasks() {
  const { t } = useTranslation();
  const { data, previousData, error, refetch } = useQuery(BACKGROUND_TASKS, {
    pollInterval: POLL_MS,
    fetchPolicy: 'network-only',
    nextFetchPolicy: 'network-only',
    notifyOnNetworkStatusChange: false,
    skipPollAttempt: () => document.visibilityState === 'hidden',
  });
  const answer = data ?? previousData;
  const activities = answer?.activities.edges.map((e) => e.node) ?? null;
  const libraries = answer?.libraries.nodes.filter((l) => l.scanning || l.analysis?.reading) ?? [];
  const count = libraries.length + (activities?.length ?? 0);
  const now = useNow(activities?.length > 0);

  return (
    <section aria-labelledby="background-tasks" className={styles.section}>
      <h2 id="background-tasks" className={styles.heading}>
        {t('Background tasks')}
        {count > 0 && <span className={styles.count}>{count}</span>}
      </h2>
      {error && !activities ? (
        <ErrorMessage error={error} onRetry={() => refetch()} />
      ) : !activities ? (
        <div className={styles.skeleton} aria-busy="true" />
      ) : count === 0 ? (
        <EmptyState
          variant="compact"
          icon="activity"
          title={t('No background task is running')}
          description={t('Library scans, media analysis, subtitle extraction and preview thumbnails appear here while the server works.')}
        />
      ) : (
        <ul className={styles.list}>
          {libraries.map((library) => (
            <LibraryRow key={library.id} library={library} />
          ))}
          {activities.map((activity) => (
            <TaskRow key={activity.id} activity={activity} now={now} />
          ))}
        </ul>
      )}
    </section>
  );
}
