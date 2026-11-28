import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { UPDATE_SERVER_SETTINGS } from '../../graphql/mutations';
import { SERVER_SETTINGS } from '../../graphql/queries';
import ServerSettingsSection from './ServerSettingsSection';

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
    choices: partial.choices ?? null,
    minimum: partial.minimum ?? null,
    maximum: partial.maximum ?? null,
    decimalMinimum: partial.decimalMinimum ?? null,
    decimalMaximum: partial.decimalMaximum ?? null,
    allowsEmpty: partial.allowsEmpty ?? false,
    advanced: partial.advanced ?? false,
    updatedAt: null,
    updatedBy: null,
    ...partial,
  };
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
    allowsEmpty: true,
    advanced: true,
  }),
];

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

async function renderSection(mocks = [settingsMock()]) {
  render(
    <MockedProvider mocks={mocks} mockLinkDefaultOptions={{ delay: 0 }}>
      <ServerSettingsSection namespace="transcoder" />
    </MockedProvider>,
  );
  await screen.findByText('HDR tone mapping');
}

describe('ServerSettingsSection', () => {
  it('shows only non-advanced settings until Advanced is opened', async () => {
    await renderSection();
    expect(screen.getByText('HDR tone mapping')).toBeTruthy();
    expect(screen.queryByText('Tone mapping algorithm')).toBeNull();
    expect(screen.queryByText('Tone mapping desaturation')).toBeNull();
    expect(screen.getByRole('button', { name: 'Advanced' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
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
              settings: [setting({ key: 'transcoder.tone_mapping.parameter', kind: 'DECIMAL', allowsEmpty: true, advanced: true, value: '', defaultValue: '' })],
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

    const input = screen.getByRole('spinbutton', { name: 'Tone mapping parameter' });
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

  it('shows no number field for an optional DECIMAL left on Automatic until Custom is chosen', async () => {
    await renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
    expect(screen.getByRole('radio', { name: 'Automatic' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('spinbutton', { name: 'Tone mapping parameter' })).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Custom' }));
    expect(screen.getByRole('spinbutton', { name: 'Tone mapping parameter' })).toBeTruthy();
  });

  it('shows Recommended from each setting defaultValue, not hardcoded in the copy', async () => {
    await renderSection();
    expect(screen.getByText('Recommended: On')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
    expect(screen.getByText('Recommended: hable')).toBeTruthy();
    expect(screen.getAllByText('Recommended: 0').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Recommended: Automatic')).toBeTruthy();
    expect(screen.getByText(/0 turns it off\./i)).toBeTruthy();
    expect(screen.queryByText(/recommended\)/i)).toBeNull();
  });

  it('offers to go back to the default only when the chosen value differs from it', async () => {
    const enabled = (value) =>
      setting({ key: 'transcoder.tone_mapping.enabled', kind: 'BOOLEAN', defaultValue: 'true', value, isDefault: false });
    await renderSection([settingsMock([enabled('false')])]);
    expect(screen.getByRole('button', { name: 'Back to On' })).toBeTruthy();
    cleanup();

    await renderSection([settingsMock([enabled('true')])]);
    expect(screen.queryByRole('button', { name: /Back to/ })).toBeNull();
  });

  it('hides the parameter while the chosen algorithm ignores it', async () => {
    const hable = TONE_SETTINGS.map((s) => (s.key === 'transcoder.tone_mapping.algorithm' ? { ...s, value: 'hable' } : s));
    await renderSection([settingsMock(hable)]);
    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
    expect(screen.getByText('Tone mapping desaturation')).toBeTruthy();
    expect(screen.queryByText('Tone mapping parameter')).toBeNull();
  });
});
