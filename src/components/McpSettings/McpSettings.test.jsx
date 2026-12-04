import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import '../../i18n';
import { CREATE_MCP_TOKEN, REVOKE_MCP_CLIENT } from '../../graphql/mutations';
import { VIEWER } from '../../graphql/queries';
import McpSettings, { claudeCodeCommand, jsonConfig, mcpAddress, mcpOf } from './McpSettings';

afterEach(cleanup);

const TOKEN = `klapz_mcp_${'ab'.repeat(32)}`;

function userWith(extensions) {
  return { id: 'VXNlcjox', username: 'alice', hasPassword: false, extensions: { nodes: extensions } };
}

const oauthGrant = {
  deviceId: 'd1',
  deviceName: 'Claude',
  client: 'claude.ai',
  clientVersion: '',
  createdAt: '2026-11-20T10:00:00Z',
  signedInAt: '2026-11-28T10:00:00Z',
  lastUsedAt: '2026-11-28T10:00:00Z',
};

const personalToken = {
  deviceId: 'd2',
  deviceName: 'Claude Code on my laptop',
  client: '',
  clientVersion: '',
  createdAt: '2026-12-01T09:00:00Z',
  signedInAt: '2026-12-01T09:00:00Z',
  lastUsedAt: null,
};

function mcp(enabled, devices = []) {
  return { extension: 'MCP', externalId: 'x', enabled, account: null, devices };
}

/** What the list asks again once a token is created or revoked: its content does not matter here. */
const viewerAgain = { request: { query: VIEWER }, result: { data: { viewer: { __typename: 'Viewer', role: null, user: null } } } };

function created(name, payload) {
  return {
    request: { query: CREATE_MCP_TOKEN, variables: { input: { name } } },
    result: { data: { createMcpToken: { __typename: 'CreateMcpTokenPayload', token: null, device: null, userErrors: [], ...payload } } },
  };
}

function renderFor(user, mocks = []) {
  render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter>
        <McpSettings session={{ user }} />
      </MemoryRouter>
    </MockedProvider>,
  );
}

function createToken(name) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Name this client' }), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Create token' }));
}

describe('the MCP address and the setup snippets', () => {
  it('points at the server’s /mcp and sends the token as a bearer header', () => {
    const address = mcpAddress('https://klapz.example');
    expect(address).toBe('https://klapz.example/mcp');
    expect(claudeCodeCommand(address, TOKEN)).toBe(
      `claude mcp add --transport http klapz https://klapz.example/mcp --header "Authorization: Bearer ${TOKEN}"`,
    );
    expect(JSON.parse(jsonConfig(address, TOKEN))).toEqual({
      mcpServers: { klapz: { type: 'http', url: 'https://klapz.example/mcp', headers: { Authorization: `Bearer ${TOKEN}` } } },
    });
  });

  it('finds the MCP connection among the others', () => {
    const on = mcp(true);
    expect(mcpOf(userWith([{ extension: 'JELLYFIN' }, on]))).toBe(on);
    expect(mcpOf(userWith([{ extension: 'JELLYFIN' }]))).toBeNull();
  });
});

describe('McpSettings', () => {
  it('only says to ask an owner while MCP is not enabled', () => {
    for (const extensions of [[], [mcp(false)]]) {
      renderFor(userWith(extensions));
      expect(screen.getByText('MCP access is not enabled for your account. Ask an owner of the server to enable it.')).toBeTruthy();
      expect(screen.getByText('Off')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Create token' })).toBeNull();
      expect(screen.queryByRole('button', { name: /MCP/ })).toBeNull();
      expect(screen.queryByText('Connected clients')).toBeNull();
      cleanup();
    }
  });

  it('gives the address and a way to create a token once enabled', () => {
    renderFor(userWith([mcp(true)]));
    expect(screen.getByText('Enabled')).toBeTruthy();
    expect(screen.getByDisplayValue(`${window.location.origin}/mcp`)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create token' })).toBeTruthy();
    expect(screen.getByText(/No client yet/)).toBeTruthy();
  });

  it('lists personal tokens and OAuth applications with their dates', () => {
    renderFor(userWith([mcp(true, [oauthGrant, personalToken])]));
    expect(screen.getByText('Claude')).toBeTruthy();
    expect(screen.getByText(/^claude\.ai · Approved on .+ · Last used on .+$/)).toBeTruthy();
    expect(screen.getByText('Claude Code on my laptop')).toBeTruthy();
    expect(screen.getByText(/^Personal token · Created on .+ · Never used$/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Revoke' })).toHaveLength(2);
  });

  it('shows a new token once, with what to paste into the client', async () => {
    const device = { __typename: 'ExtensionDevice', ...personalToken };
    renderFor(userWith([mcp(true)]), [created('Claude Code on my laptop', { token: TOKEN, device }), viewerAgain]);
    createToken('  Claude Code on my laptop ');

    expect(await screen.findByDisplayValue(TOKEN)).toBeTruthy();
    expect(screen.getByText('Copy this token now: it will not be shown again.')).toBeTruthy();
    expect(screen.getByText('Token for Claude Code on my laptop')).toBeTruthy();
    const address = `${window.location.origin}/mcp`;
    expect(screen.getByText(claudeCodeCommand(address, TOKEN))).toBeTruthy();
    expect(screen.getByText((_, node) => node?.tagName === 'PRE' && node.textContent === jsonConfig(address, TOKEN))).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Create token' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByDisplayValue(TOKEN)).toBeNull();
    expect(screen.queryByText(/Bearer/)).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Name this client' }).value).toBe('');
  });

  it('says why a token was refused', async () => {
    const refusal = { __typename: 'CreateMcpTokenError', field: ['name'], message: 'invalid name', code: 'INVALID_NAME' };
    renderFor(userWith([mcp(true)]), [created('', { userErrors: [refusal] }), viewerAgain]);
    createToken('   ');
    expect((await screen.findByRole('alert')).textContent).toBe('Give the client a name of 1 to 64 characters.');
    expect(screen.queryByText(/Bearer/)).toBeNull();
  });

  it('revokes a client for the signed-in user', async () => {
    const revoked = vi.fn(() => ({ data: { forgetExtensionDevice: true } }));
    renderFor(userWith([mcp(true, [personalToken])]), [
      { request: { query: REVOKE_MCP_CLIENT, variables: { userId: 'VXNlcjox', deviceId: 'd2' } }, result: revoked },
      viewerAgain,
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(revoked).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Revoke' }).disabled).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
