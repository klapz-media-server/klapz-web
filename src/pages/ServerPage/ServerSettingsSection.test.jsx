import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import i18n from '../../i18n';
import { UPDATE_SERVER_SETTINGS } from '../../graphql/mutations';
import { SERVER_SETTINGS } from '../../graphql/queries';
import ServerSettingsSection from './ServerSettingsSection';
import { integerValue } from './settingText';

beforeAll(async () => {
  await i18n.changeLanguage('en');
});

afterEach(cleanup);

function setting(partial) {
  return {
    __typename: 'ServerSetting',
    description: partial.description ?? '',
    value: partial.value ?? partial.defaultValue ?? '',
    defaultValue: partial.defaultValue ?? '',
    isDefault: partial.isDefault ?? true,
    perLibrary: partial.perLibrary ?? false,
    choices: partial.choices ?? null,
    minimum: partial.minimum ?? null,
    maximum: partial.maximum ?? null,
    decimalMinimum: partial.decimalMinimum ?? null,
    decimalMaximum: partial.decimalMaximum ?? null,
    optional: partial.optional ?? false,
    advanced: partial.advanced ?? false,
    readOnly: partial.readOnly ?? false,
    environmentVariable: partial.environmentVariable ?? null,
    updatedAt: null,
    updatedBy: null,
    ...partial,
  };
}

function toneCache() {
  return new InMemoryCache({ typePolicies: { ServerSetting: { keyFields: ['key'] } } });
}

const TONE_SETTINGS = [
  setting({ key: 'transcoder.tone_mapping.enabled', kind: 'BOOLEAN', defaultValue: 'true', value: 'true' }),
  setting({
    key: 'transcoder.tone_mapping.algorithm',
    kind: 'CHOICE',
    defaultValue: 'hable',
    // Not the default: hable ignores the parameter, which would then be hidden.
    value: 'reinhard',
    choices: ['bt2390', 'hable', 'mobius', 'reinhard', 'clip'],
    advanced: true,
  }),
  setting({
    key: 'transcoder.tone_mapping.desaturation',
    kind: 'DECIMAL',
    defaultValue: '0',
    value: '0',
    decimalMinimum: 0,
    decimalMaximum: 10,
    advanced: true,
  }),
  setting({
    key: 'transcoder.tone_mapping.parameter',
    kind: 'DECIMAL',
    defaultValue: '',
    value: '',
    decimalMinimum: 0,
    decimalMaximum: 100,
    optional: true,
    advanced: true,
  }),
];

/** A decimal typed in a field: one the client has no list for. */
const RATIO = setting({
  key: 'transcoder.example.ratio',
  kind: 'DECIMAL',
  defaultValue: '0',
  value: '0',
  decimalMinimum: 0,
  decimalMaximum: 10,
  advanced: true,
});

function settingsMock(nodes = TONE_SETTINGS) {
  return {
    request: { query: SERVER_SETTINGS, variables: { namespace: 'transcoder' } },
    result: {
      data: {
        server: {
          __typename: 'Server',
          id: 'U2VydmVyOjE=',
          settings: { __typename: 'ServerSettingConnection', nodes },
        },
      },
    },
    maxUsageCount: Number.POSITIVE_INFINITY,
  };
}

async function renderSection(mocks = [settingsMock()], cache = toneCache()) {
  render(
    <MockedProvider mocks={mocks} cache={cache} mockLinkDefaultOptions={{ delay: 0 }}>
      <ServerSettingsSection namespace="transcoder" />
    </MockedProvider>,
  );
  await screen.findByText('HDR tone mapping');
}

describe('ServerSettingsSection tone mapping', () => {
  it('shows only non-advanced settings until Advanced is opened', async () => {
    await renderSection();
    expect(screen.getByText('HDR tone mapping')).toBeTruthy();
    expect(screen.queryByText('Tone mapping algorithm')).toBeNull();
    expect(screen.queryByText('Tone mapping desaturation')).toBeNull();
    const advanced = screen.getByRole('button', { name: 'Advanced' });
    expect(advanced.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(advanced);
    expect(advanced.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Tone mapping algorithm')).toBeTruthy();
    expect(screen.getByText('Tone mapping desaturation')).toBeTruthy();
    expect(screen.getByText('Tone mapping parameter')).toBeTruthy();
  });

  it('goes back to Automatic for an optional DECIMAL with one click', async () => {
    let saved;
    const updateMock = {
      request: {
        query: UPDATE_SERVER_SETTINGS,
        variables: { input: { settings: [{ key: 'transcoder.tone_mapping.parameter', value: '' }] } },
      },
      result: () => {
        saved = true;
        return {
          data: {
            updateServerSettings: {
              settings: [setting({ key: 'transcoder.tone_mapping.parameter', kind: 'DECIMAL', optional: true, advanced: true, value: '', defaultValue: '' })],
              userErrors: [],
            },
          },
        };
      },
    };

    const withValue = TONE_SETTINGS.map((s) =>
      s.key === 'transcoder.tone_mapping.parameter' ? { ...s, value: '2', isDefault: false } : s,
    );
    await renderSection([settingsMock(withValue), updateMock]);
    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));

    const input = screen.getByRole('textbox', { name: 'Tone mapping parameter' });
    expect(input).toHaveProperty('value', '2');
    expect(screen.getByText('From 0 to 100')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Custom' }).getAttribute('aria-checked')).toBe('true');

    // Emptying the field is not Automatic: nothing is sent.
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(saved).toBeUndefined();

    fireEvent.click(screen.getByRole('radio', { name: 'Automatic' }));
    await waitFor(() => expect(saved).toBe(true));
  });

  it('saves a DECIMAL in canonical form', async () => {
    const updated = setting({
      key: 'transcoder.example.ratio',
      kind: 'DECIMAL',
      defaultValue: '0',
      value: '0.5',
      isDefault: false,
      decimalMinimum: 0,
      decimalMaximum: 10,
      advanced: true,
      updatedAt: '2026-12-02T10:00:00Z',
    });
    const updateMock = {
      request: {
        query: UPDATE_SERVER_SETTINGS,
        variables: { input: { settings: [{ key: 'transcoder.example.ratio', value: '0.5' }] } },
      },
      result: {
        data: {
          updateServerSettings: {
            __typename: 'UpdateServerSettingsPayload',
            settings: [updated],
            userErrors: [],
          },
        },
      },
    };

    await renderSection([settingsMock([...TONE_SETTINGS, RATIO]), updateMock]);
    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
    const input = screen.getByRole('textbox', { name: 'transcoder.example.ratio' });
    fireEvent.change(input, { target: { value: ' 0.50 ' } });
    fireEvent.blur(input);
    await waitFor(() => expect(input).toHaveProperty('value', '0.5'));
  });

  it('refuses an out-of-range DECIMAL without sending it', async () => {
    let saved;
    const updateMock = {
      request: {
        query: UPDATE_SERVER_SETTINGS,
        variables: { input: { settings: [{ key: 'transcoder.example.ratio', value: '11' }] } },
      },
      result: () => {
        saved = true;
        return { data: { updateServerSettings: { settings: [], userErrors: [] } } };
      },
    };

    await renderSection([settingsMock([...TONE_SETTINGS, RATIO]), updateMock]);
    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
    const input = screen.getByRole('textbox', { name: 'transcoder.example.ratio' });
    fireEvent.change(input, { target: { value: '11' } });
    fireEvent.blur(input);
    await screen.findByText('Enter a number in the allowed range, or leave it empty if the setting allows it.');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input).toHaveProperty('value', '11');
    expect(saved).toBeUndefined();
  });

  it('turns a switch on and off from a select', async () => {
    let sent;
    const off = {
      request: {
        query: UPDATE_SERVER_SETTINGS,
        variables: { input: { settings: [{ key: 'transcoder.tone_mapping.enabled', value: 'false' }] } },
      },
      result: () => {
        sent = 'false';
        return { data: { updateServerSettings: { __typename: 'UpdateServerSettingsPayload', settings: [], userErrors: [] } } };
      },
    };
    await renderSection([settingsMock(), off]);
    const select = screen.getByRole('combobox', { name: 'HDR tone mapping' });
    expect(screen.getByText('On')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'On' })).toBeNull();
    fireEvent.keyDown(select, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['On', 'Off']);
    fireEvent.click(screen.getByRole('option', { name: 'Off' }));
    await waitFor(() => expect(sent).toBe('false'));
  });

  it('picks the desaturation and the peak from lists, their landmarks named', async () => {
    const peak = setting({
      key: 'transcoder.tone_mapping.peak',
      kind: 'DECIMAL',
      defaultValue: '0',
      value: '0',
      decimalMinimum: 0,
      decimalMaximum: 100,
      advanced: true,
    });
    // reinhard, the algorithm set, reads the peak (bt2390 would hide it).
    await renderSection([settingsMock([...TONE_SETTINGS, peak])]);
    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
    expect(screen.queryByRole('textbox', { name: 'Tone mapping desaturation' })).toBeNull();

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Tone mapping desaturation' }), { key: 'ArrowDown' });
    let options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toHaveLength(21);
    expect(options.slice(0, 3)).toEqual(['0Off', '0.5', '1']);
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Tone mapping desaturation' }), { key: 'Escape' });

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Tone mapping peak' }), { key: 'ArrowDown' });
    options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toHaveLength(101);
    expect(options[0]).toBe('0From the file');
    expect(options[10]).toBe('101,000 cd/m²');
  });

  it('shows no number field for an optional DECIMAL left on Automatic until Custom is chosen', async () => {
    await renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
    expect(screen.getByRole('radio', { name: 'Automatic' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('textbox', { name: 'Tone mapping parameter' })).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Custom' }));
    expect(screen.getByRole('textbox', { name: 'Tone mapping parameter' })).toBeTruthy();
  });

  it('shows each key behind an info tip, and no default value', async () => {
    await renderSection();
    const keys = () => screen.getAllByRole('tooltip', { hidden: true }).map((tip) => tip.textContent);
    expect(keys()).toContain('transcoder.tone_mapping.enabled');
    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
    expect(keys()).toContain('transcoder.tone_mapping.algorithm');
    expect(screen.queryByText(/Recommended/)).toBeNull();
    expect(screen.queryByText(/^From .* by default$/)).toBeNull();
    expect(screen.getByText(/0 turns it off\./i)).toBeTruthy();
  });

  it('hides the parameter while the chosen algorithm ignores it', async () => {
    const hable = TONE_SETTINGS.map((s) => (s.key === 'transcoder.tone_mapping.algorithm' ? { ...s, value: 'hable' } : s));
    await renderSection([settingsMock(hable)]);
    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
    expect(screen.getByText('Tone mapping desaturation')).toBeTruthy();
    expect(screen.queryByText('Tone mapping parameter')).toBeNull();
  });
});

const crf = {
  __typename: 'ServerSetting',
  key: 'transcoder.h264.crf',
  description: 'The constant rate factor x264 aims for.',
  kind: 'INTEGER',
  perLibrary: false,
  value: '',
  defaultValue: '',
  isDefault: true,
  readOnly: false,
  environmentVariable: 'TRANSCODER_H264_CRF',
  optional: true,
  choices: [],
  minimum: '0',
  maximum: '51',
  decimalMinimum: null,
  decimalMaximum: null,
  advanced: false,
  updatedAt: null,
  updatedBy: null,
};

/** An optional whole number typed in a field: one the client has no list for. */
const limit = { ...crf, key: 'transcoder.example.limit', environmentVariable: 'TRANSCODER_EXAMPLE_LIMIT' };

function listing(...nodes) {
  return {
    request: { query: SERVER_SETTINGS, variables: { namespace: 'transcoder' } },
    result: { data: { server: { __typename: 'Server', id: 'server', settings: { __typename: 'ServerSettingConnection', nodes } } } },
  };
}

const listed = listing(limit);

function saved(value, base = limit) {
  return {
    request: { query: UPDATE_SERVER_SETTINGS, variables: { input: { settings: [{ key: base.key, value }] } } },
    result: {
      data: {
        updateServerSettings: {
          __typename: 'UpdateServerSettingsPayload',
          settings: [{ ...base, value, isDefault: false, updatedAt: '2026-11-28T10:00:00Z' }],
          userErrors: [],
        },
      },
    },
  };
}

async function crfField(mocks, listedFirst = listed) {
  render(
    // A setting is named by its key, as in the app's cache, so a change's answer replaces it.
    <MockedProvider mocks={[listedFirst, ...mocks]} cache={new InMemoryCache({ typePolicies: { ServerSetting: { keyFields: ['key'] } } })}>
      <ServerSettingsSection namespace="transcoder" />
    </MockedProvider>,
  );
  return screen.findByLabelText('transcoder.example.limit');
}

describe('integerValue', () => {
  it('reads a whole number within bounds in canonical form', () => {
    expect(integerValue(crf, ' 028 ')).toBe('28');
    expect(integerValue(crf, '0')).toBe('0');
    expect(integerValue(crf, '51')).toBe('51');
  });

  it('takes empty for none only when the setting is optional', () => {
    expect(integerValue(crf, '  ')).toBe('');
    expect(integerValue({ ...crf, optional: false }, '')).toBeUndefined();
  });

  it('refuses what is not a whole number within bounds', () => {
    for (const text of ['52', '-1', '2.5', 'abc', '1e1']) expect(integerValue(crf, text)).toBeUndefined();
  });
});

describe('ServerSettingsSection H.264 quality', () => {
  it('picks the quality from a list, Automatic first, and goes back to it', async () => {
    const sent = [];
    const track = (mock, name) => ({ ...mock, result: () => (sent.push(name), mock.result) });
    const automatic = {
      request: { query: UPDATE_SERVER_SETTINGS, variables: { input: { settings: [{ key: crf.key, value: null }] } } },
      result: { data: { updateServerSettings: { __typename: 'UpdateServerSettingsPayload', settings: [crf], userErrors: [] } } },
    };
    render(
      <MockedProvider
        mocks={[listing(crf), track(saved('28', crf), 'saved'), track(automatic, 'automatic')]}
        cache={new InMemoryCache({ typePolicies: { ServerSetting: { keyFields: ['key'] } } })}
      >
        <ServerSettingsSection namespace="transcoder" />
      </MockedProvider>,
    );
    const select = await screen.findByRole('combobox', { name: 'H.264 quality (CRF)' });
    expect(screen.getByText('Automatic')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'H.264 quality (CRF)' })).toBeNull();

    fireEvent.keyDown(select, { key: 'ArrowDown' });
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(53);
    expect(options[1].textContent).toBe('0Lossless');
    fireEvent.click(screen.getByText('28'));
    await waitFor(() => expect(sent).toEqual(['saved']));

    fireEvent.keyDown(select, { key: 'ArrowDown' });
    fireEvent.click(screen.getByRole('option', { name: 'Automatic' }));
    await waitFor(() => expect(sent).toEqual(['saved', 'automatic']));
  });
});

describe('ServerSettingsSection optional integer', () => {
  it('shows an empty optional integer as automatic', async () => {
    const field = await crfField([]);
    expect(field.value).toBe('');
    expect(field.placeholder).toBe('Automatic');
  });

  it('saves a number in canonical form', async () => {
    const field = await crfField([saved('28')]);
    fireEvent.change(field, { target: { value: ' 028 ' } });
    fireEvent.blur(field);
    await waitFor(() => expect(field.value).toBe('28'));
  });

  it('goes back to automatic when emptied', async () => {
    const reset = {
      request: { query: UPDATE_SERVER_SETTINGS, variables: { input: { settings: [{ key: limit.key, value: null }] } } },
      result: {
        data: { updateServerSettings: { __typename: 'UpdateServerSettingsPayload', settings: [limit], userErrors: [] } },
      },
    };
    const sent = [];
    const track = (mock, name) => ({ ...mock, result: () => (sent.push(name), mock.result) });
    const field = await crfField([track(saved('28'), 'saved'), track(reset, 'reset')]);
    fireEvent.change(field, { target: { value: '28' } });
    fireEvent.blur(field);
    await waitFor(() => expect(sent).toEqual(['saved']));
    fireEvent.change(field, { target: { value: '' } });
    fireEvent.blur(field);
    await waitFor(() => expect(sent).toEqual(['saved', 'reset']));
  });

  it('refuses an out-of-range value without sending it', async () => {
    const field = await crfField([]);
    fireEvent.change(field, { target: { value: '60' } });
    fireEvent.blur(field);
    // The refusal shows under the field, in place of its hint.
    await screen.findByText('Enter a whole number from 0 to 51, or leave it empty.');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(field, { target: { value: '' } });
    fireEvent.blur(field);
    await waitFor(() => expect(field.getAttribute('aria-invalid')).toBeNull());
    expect(screen.getByText('From 0 to 51')).toBeTruthy();
  });

  it('shows a setting the server was started with as read-only', async () => {
    const configured = { ...limit, value: '20', isDefault: false, readOnly: true };
    const field = await crfField([], listing(configured));
    expect(field.value).toBe('20');
    expect(field.disabled).toBe(true);
    expect(screen.getByText(/Set by the server in TRANSCODER_EXAMPLE_LIMIT/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Clear/ })).toBeNull();
  });
});
