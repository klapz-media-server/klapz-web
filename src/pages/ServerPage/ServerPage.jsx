import { useQuery } from '@apollo/client/react';
import { Navigate, useLocation, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import BackgroundTasks from '../../components/BackgroundTasks/BackgroundTasks';
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage';
import NowPlaying from '../../components/NowPlaying/NowPlaying';
import SidebarLayout from '../../components/SidebarLayout/SidebarLayout';
import Spinner from '../../components/Spinner/Spinner';
import { ADMIN_USERS } from '../../graphql/queries';
import { usePageTitle } from '../../hooks/usePageTitle';
import { useViewer } from '../../hooks/useViewer';
import { readParam } from '../../utils/routes';
import LibraryPanel, { LIBRARIES_PATH, NewLibraryPanel, libraryAdminPath, libraryIcon } from './LibraryPanel';
import ServerSettingsSection from './ServerSettingsSection';
import UsersSection from './UsersSection';
import styles from './ServerPage.module.css';

/** What the server is doing: what is being played, then its work on files. */
function ActivitySection() {
  return (
    <>
      <NowPlaying />
      <BackgroundTasks />
    </>
  );
}

// `data`: whether the section shows the users and libraries, which the page loads for all of them.
const SECTIONS = [
  { id: 'activity', icon: 'play', label: (t) => t('Activity'), Component: ActivitySection, data: false },
  { id: 'libraries', icon: 'folder', label: (t) => t('Libraries'), Component: null, data: true },
  { id: 'users', icon: 'person', label: (t) => t('Users'), Component: UsersSection, data: true },
];

// The sections of `/servers/settings/:sub`, one per namespace of the server's settings.
const SETTINGS = [
  {
    id: 'general',
    label: (t) => t('General'),
    intro: (t) => t('What concerns the server as a whole. Each change is saved at once.'),
  },
  {
    id: 'transcoder',
    label: (t) => t('Transcoder'),
    intro: (t) => t('How the server converts what a player cannot read as it is. Each change is saved at once and applies from the next playback.'),
  },
  {
    id: 'analysis',
    label: (t) => t('Analysis'),
    intro: (t) => t('What the server reads of each file once it is found, and how many files it reads at once. Each change is saved at once.'),
  },
];

/**
 * /servers/:section — server administration, for its owners: what is being played and what is
 * done to files, the libraries, the users with their roles and Plex access.
 * /servers/libraries/:sub — one library (`new` for a new one), changed in the page; without
 * one, the first library.
 * /servers/settings/:sub — the server's settings, one namespace per section.
 */
export default function ServerPage() {
  const { t } = useTranslation();
  const { section, sub } = useParams();
  const location = useLocation();
  const { owner, loading: viewerLoading } = useViewer();
  const { data, loading, error, refetch } = useQuery(ADMIN_USERS, { skip: !owner });
  const settings = section === 'settings' ? SETTINGS.find((s) => s.id === sub) : null;
  const current = settings ?? SECTIONS.find((s) => s.id === section);
  const libraries = data?.libraries.nodes ?? [];
  const libraryId = section === 'libraries' && sub && sub !== 'new' ? readParam(sub) : null;
  const library = libraryId ? libraries.find((l) => l.id === libraryId) : null;
  let pageLabel = current?.label(t);
  if (library) pageLabel = library.title;
  else if (section === 'libraries' && sub === 'new') pageLabel = t('New library');
  usePageTitle(pageLabel ? `${pageLabel} · ${t('Server settings')}` : t('Server settings'));

  if (section === 'settings' && !settings) return <Navigate to="/servers/settings/general" replace />;
  if (!current) return <Navigate to="/servers/activity" replace />;
  if (!settings && sub && section !== 'libraries') return <Navigate to={`/servers/${section}`} replace />;
  // A library deleted, or never there: back to the list.
  // No library named, deleted, or never there: the first one, or a new one when there is none.
  // A notice (the deletion just made) goes along.
  if (section === 'libraries' && data && (sub ? libraryId && !library : true)) {
    const first = libraries[0];
    return <Navigate to={first ? libraryAdminPath(first) : `${LIBRARIES_PATH}/new`} state={location.state} replace />;
  }
  if (viewerLoading) return <Spinner fullPage />;
  if (!owner) {
    return (
      <div className={styles.page}>
        <ErrorMessage title={t('Reserved for the owners of the server')}>
          <p className={styles.denied}>{t('Ask an owner of the server to make you one.')}</p>
        </ErrorMessage>
      </div>
    );
  }

  // Those waiting for activation are what an owner comes for: the menu counts them.
  const waiting = data?.users.nodes.filter((u) => !u.active).length ?? 0;
  const { Component } = current;
  let body;
  if (settings) body = <ServerSettingsSection key={settings.id} namespace={settings.id} intro={settings.intro(t)} />;
  else if (!current.data) body = <Component />;
  else if (loading && !data) body = <Spinner />;
  else if (error) body = <ErrorMessage error={error} onRetry={() => refetch()} />;
  else if (library) body = <LibraryPanel key={library.id} library={library} />;
  else if (section === 'libraries') body = <NewLibraryPanel />;
  else body = <Component users={data.users.nodes} libraries={libraries} />;

  return (
    <SidebarLayout
      title={t('Server settings')}
      items={[
        ...SECTIONS.map((s) =>
          s.id === 'libraries'
            ? {
                icon: s.icon,
                label: s.label(t),
                children: [
                  ...libraries.map((l) => ({ to: libraryAdminPath(l), icon: libraryIcon(l), label: l.title })),
                  { to: `${LIBRARIES_PATH}/new`, icon: 'plus', label: t('Add library') },
                ],
              }
            : {
                to: `/servers/${s.id}`,
                icon: s.icon,
                label: s.label(t),
                badge: s.id === 'users' ? waiting : 0,
              },
        ),
        {
          icon: 'settings',
          label: t('Settings'),
          children: SETTINGS.map((s) => ({ to: `/servers/settings/${s.id}`, label: s.label(t) })),
        },
      ]}
    >
      {body}
    </SidebarLayout>
  );
}
