import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import i18n from '../../i18n';
import { RUN_MEDIA_TASKS } from '../../graphql/mutations';
import MediaTasksDialog from './MediaTasksDialog';

const SHOW = { id: 'SXRlbTo1NzcxOTQ=', title: 'Solo Leveling' };

beforeAll(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal ??= function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function close() {
    this.open = false;
  };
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

function answer(kind, payload) {
  return {
    request: { query: RUN_MEDIA_TASKS, variables: { input: { targetId: SHOW.id, kinds: [kind] } } },
    result: {
      data: {
        runMediaTasks: { __typename: 'RunMediaTasksPayload', queuedFileCount: 0, userErrors: [], ...payload },
      },
    },
  };
}

async function render(mocks, onClose = () => {}) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MockedProvider mocks={mocks} mockLinkDefaultOptions={{ delay: 0 }}>
        <MediaTasksDialog target={SHOW} onClose={onClose} />
      </MockedProvider>,
    );
  });
}

/** The row of a task, by its label. */
const row = (label) => [...container.querySelectorAll('li')].find((li) => li.textContent.startsWith(label));

async function start(label) {
  await act(async () => row(label).querySelector('button').click());
  for (let i = 0; i < 3; i += 1) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  }
}

describe('MediaTasksDialog', () => {
  it('offers the four tasks for what it was opened on', async () => {
    await render([]);
    expect(container.querySelector('h2').textContent).toBe('Background tasks');
    expect(container.textContent).toContain('For Solo Leveling.');
    expect([...container.querySelectorAll('li')].map((li) => li.querySelector('span').textContent)).toEqual([
      'Analyze',
      'Deep analysis',
      'Extract subtitles',
      'Generate preview thumbnails',
    ]);
  });

  it('starts one task and says how many files it was queued on', async () => {
    await render([answer('PREVIEW_THUMBNAILS', { queuedFileCount: 12 })]);
    await start('Generate preview thumbnails');
    expect(row('Generate preview thumbnails').querySelector('[role="status"]').textContent).toBe('Queued on 12 files');
    expect(row('Analyze').querySelector('[role="status"]')).toBeNull();
  });

  it('tells a refusal apart from a library whose files are not read', async () => {
    await render([
      answer('MEDIA_ANALYSIS', {
        userErrors: [{ __typename: 'RunMediaTasksUserError', field: ['input', 'targetId'], code: 'TARGET_NOT_FOUND' }],
      }),
      answer('DEEP_ANALYSIS', {
        userErrors: [{ __typename: 'RunMediaTasksUserError', field: ['input', 'targetId'], code: 'UNSUPPORTED_KIND' }],
      }),
    ]);
    await start('Analyze');
    await start('Deep analysis');
    expect(row('Analyze').querySelector('[role="alert"]').textContent).toBe(
      'This no longer exists, or you may not change it.',
    );
    expect(row('Deep analysis').querySelector('[role="alert"]').textContent).toBe('This kind of library is not scanned.');
  });

  it('closes, forgetting what it said', async () => {
    const onClose = vi.fn();
    await render([answer('MEDIA_ANALYSIS', { queuedFileCount: 0 })], onClose);
    await start('Analyze');
    expect(row('Analyze').textContent).toContain('No file to work on.');
    const close = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Close');
    await act(async () => close.click());
    expect(onClose).toHaveBeenCalledOnce();
  });
});
