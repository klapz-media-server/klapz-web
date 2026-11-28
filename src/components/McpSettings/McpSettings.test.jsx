import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import '../../i18n';
import McpSettings, { claudeCodeCommand, mcpAddress, mcpOf } from './McpSettings';

afterEach(cleanup);

function userWith(extensions) {
  return { id: 'VXNlcjox', username: 'alice', hasPassword: false, extensions: { nodes: extensions } };
}

const enabled = {
  extension: 'MCP',
  externalId: 'x',
  enabled: true,
  account: null,
  devices: [{ deviceId: 'd1', deviceName: 'Claude', client: 'claude.ai', clientVersion: '', signedInAt: '2026-11-28T10:00:00Z' }],
};

function renderFor(user) {
  render(
    <MockedProvider mocks={[]}>
      <MemoryRouter>
        <McpSettings session={{ user }} />
      </MemoryRouter>
    </MockedProvider>,
  );
}

describe('the MCP address and Claude Code', () => {
  it('points at the server’s /mcp, OAuth doing the rest', () => {
    const address = mcpAddress('https://klapz.example');
    expect(address).toBe('https://klapz.example/mcp');
    expect(claudeCodeCommand(address)).toBe('claude mcp add --transport http klapz https://klapz.example/mcp');
  });

  it('finds the MCP connection among the others', () => {
    expect(mcpOf(userWith([{ extension: 'JELLYFIN' }, enabled]))).toBe(enabled);
    expect(mcpOf(userWith([{ extension: 'JELLYFIN' }]))).toBeNull();
  });
});

describe('McpSettings', () => {
  it('gives the address and offers to switch MCP on when it is off', () => {
    renderFor(userWith([]));
    expect(screen.getByDisplayValue(`${window.location.origin}/mcp`)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Enable MCP' })).toBeTruthy();
    expect(screen.queryByText('Approved applications')).toBeNull();
  });

  it('lists the applications approved once it is on', () => {
    renderFor(userWith([enabled]));
    expect(screen.getByText('Claude')).toBeTruthy();
    expect(screen.getByText(/claude\.ai/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Revoke' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Disable MCP' })).toBeTruthy();
  });
});
