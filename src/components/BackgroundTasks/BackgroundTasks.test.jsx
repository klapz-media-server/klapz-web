import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { BACKGROUND_TASKS } from '../../graphql/queries';
import BackgroundTasks from './BackgroundTasks';

const images = [];
const LIBRARY = { __typename: 'Library', id: 'TGlicmFyeTox', title: 'Anime' };

const EPISODE = {
  __typename: 'Episode',
  id: 'SXRlbTo1NzcyMDA=',
  title: 'I’m Used to It',
  guid: 'plex://episode/1',
  slug: 'solo-leveling-s01e01',
  number: 1,
  durationMs: 1440000,
  images,
  watchState: { __typename: 'WatchState', isWatched: false, offsetMs: 0, viewCount: 0 },
  season: { __typename: 'Season', id: 'SXRlbTo1NzcxOTU=', slug: 'solo-leveling-s01', number: 1, guid: 'plex://season/1', images },
  show: { __typename: 'Show', id: 'SXRlbTo1NzcxOTQ=', slug: 'solo-leveling', title: 'Solo Leveling', guid: 'plex://show/1', images },
};

function activity(id, kind, item, filename) {
  return {
    __typename: 'Activity',
    id,
    kind,
    startedAt: new Date(Date.now() - 65000).toISOString(),
    library: LIBRARY,
    file: { __typename: 'MediaFile', id: `${id}-file`, filename },
    item,
  };
}

function library(id, title, scanning, analysis) {
  const counts = { fileCount: 0, readFileCount: 0, completeFileCount: 0, reading: false, ...analysis };
  return { __typename: 'Library', id, title, scanning, analysis: { __typename: 'LibraryAnalysis', ...counts } };
}

function answer(nodes, libraries = []) {
  return {
    request: { query: BACKGROUND_TASKS },
    result: {
      data: {
        libraries: { __typename: 'LibraryConnection', nodes: libraries },
        activities: {
          __typename: 'ActivityConnection',
          edges: nodes.map((node) => ({ __typename: 'ActivityEdge', node })),
        },
      },
    },
  };
}

beforeAll(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  await i18n.changeLanguage('en');
});

let root;
let container;
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(mocks) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  const cache = new InMemoryCache({ possibleTypes: { Item: ['Movie', 'Show', 'Season', 'Episode'] } });
  await act(async () => {
    root.render(
      <MockedProvider mocks={mocks} cache={cache} mockLinkDefaultOptions={{ delay: 0 }}>
        <MemoryRouter>
          <BackgroundTasks />
        </MemoryRouter>
      </MockedProvider>,
    );
  });
  for (let i = 0; i < 3; i += 1) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  }
}

describe('BackgroundTasks', () => {
  it('lists each task with what it works on and how long it has run', async () => {
    await render([
      answer([
        activity('QWN0aXZpdHk6MQ==', 'SUBTITLE_EXTRACTION', EPISODE, 'Solo Leveling S01E01.mkv'),
        activity('QWN0aXZpdHk6Mg==', 'PREVIEW_THUMBNAILS', null, 'Gone.mkv'),
      ]),
    ]);
    const rows = [...container.querySelectorAll('li')];
    expect(container.querySelector('h2').textContent).toBe('Background tasks2');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Subtitle extraction');
    expect(rows[0].querySelector('a').textContent).toBe('Solo Leveling — S1 · E1 I’m Used to It');
    expect(rows[0].textContent).toContain('Anime · Solo Leveling S01E01.mkv');
    expect(rows[0].textContent).toContain('1:05');
    expect(rows[1].textContent).toContain('Preview thumbnail generation');
    expect(rows[1].textContent).toContain('Removed from the library');
  });

  it('lists the libraries being scanned or read, with how far the reading is', async () => {
    await render([
      answer(
        [],
        [
          library('TGlicmFyeTox', 'Anime', true),
          library('TGlicmFyeToy', 'Films', false, { fileCount: 40, readFileCount: 10, reading: true }),
          library('TGlicmFyeToz', 'Series', false, { fileCount: 5, readFileCount: 5, completeFileCount: 5 }),
        ],
      ),
    ]);
    const rows = [...container.querySelectorAll('li')];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Library scan');
    expect(rows[0].textContent).toContain('Scanning…');
    expect(rows[0].querySelector('a').textContent).toBe('Anime');
    expect(rows[1].textContent).toContain('Reading files… 10/40');
    expect(rows[1].querySelector('[role="progressbar"]').getAttribute('aria-valuenow')).toBe('10');
  });

  it('says so when the server is idle', async () => {
    await render([answer([], [library('TGlicmFyeTox', 'Anime', false)])]);
    expect(container.querySelector('li')).toBeNull();
    expect(container.textContent).toContain('No background task is running');
  });
});
