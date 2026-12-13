import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import '../../i18n';
import { APPROVE_MCP_CLIENT } from '../../graphql/mutations';
import { MCP_CLIENT } from '../../graphql/queries';
import OAuthPage, { answerOutcome, authorizationRequest } from './OAuthPage';

vi.mock('../../apollo/client', () => ({ checkSession: vi.fn() }));
vi.mock('../../hooks/useViewer', () => ({
  useViewer: () => ({ viewer: { role: 'USER' }, user: { id: 'VXNlcjox', username: 'alice' }, loading: false }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('authorizationRequest', () => {
  it('takes the parameters the official API checks again from the address', () => {
    const params = new URLSearchParams(
      'response_type=code&client_id=abc&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&state=s%20t&code_challenge=xyz&code_challenge_method=S256&scope=mcp',
    );
    expect(authorizationRequest(params)).toEqual({
      clientId: 'abc',
      redirectUri: 'https://claude.ai/api/mcp/auth_callback',
      state: 's t',
      codeChallenge: 'xyz',
      codeChallengeMethod: 'S256',
    });
  });

  it('leaves what is missing for the server to refuse', () => {
    expect(authorizationRequest(new URLSearchParams(''))).toEqual({
      clientId: '',
      redirectUri: '',
      state: null,
      codeChallenge: null,
      codeChallengeMethod: null,
    });
  });
});

const DENIED = 'https://claude.ai/cb?error=access_denied&state=s';
const disabled = { field: [], message: 'MCP is off', code: 'EXTENSION_DISABLED' };

describe('answerOutcome', () => {
  it('follows the client’s address when there is one', () => {
    expect(answerOutcome({ redirectTo: 'https://claude.ai/cb?code=c', userErrors: [] })).toEqual({ redirectTo: 'https://claude.ai/cb?code=c' });
  });

  it('stays when MCP is not enabled for the user, keeping the way back to the client', () => {
    expect(answerOutcome({ redirectTo: DENIED, userErrors: [disabled] })).toEqual({ disabled: true, redirectTo: DENIED });
  });

  it('stays with the server’s reason when nothing may be sent', () => {
    expect(answerOutcome({ redirectTo: null, userErrors: [{ field: [], message: 'unknown client', code: 'INVALID_CLIENT' }] })).toEqual({
      failure: 'unknown client',
    });
    expect(answerOutcome(null)).toEqual({ failure: null });
  });
});

describe('OAuthPage', () => {
  it('says MCP is not enabled instead of sending the browser back at once', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, origin: window.location.origin, host: window.location.host, assign });
    const request = {
      clientId: 'abc',
      redirectUri: 'https://claude.ai/cb',
      state: 's',
      codeChallenge: 'xyz',
      codeChallengeMethod: 'S256',
    };
    const mocks = [
      {
        request: { query: MCP_CLIENT, variables: { clientId: 'abc', redirectUri: 'https://claude.ai/cb' } },
        result: { data: { mcpClient: { __typename: 'McpClient', name: 'Claude', redirectHost: 'claude.ai' } } },
      },
      {
        request: { query: APPROVE_MCP_CLIENT, variables: { input: request } },
        result: {
          data: {
            approveMcpClient: {
              __typename: 'AnswerMcpClientPayload',
              redirectTo: DENIED,
              userErrors: [{ __typename: 'McpAuthorizationError', ...disabled }],
            },
          },
        },
      },
    ];
    const address = `/oauth/authorize?response_type=code&client_id=abc&redirect_uri=${encodeURIComponent('https://claude.ai/cb')}&state=s&code_challenge=xyz&code_challenge_method=S256`;
    render(
      <MockedProvider mocks={mocks}>
        <MemoryRouter initialEntries={[address]}>
          <OAuthPage />
        </MemoryRouter>
      </MockedProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Allow' }));
    expect(await screen.findByText('MCP is not enabled for your account')).toBeTruthy();
    expect(
      screen.getByText('An owner of the server has not enabled MCP for your account, so this application cannot be approved.'),
    ).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Back to Claude' }));
    expect(assign).toHaveBeenCalledWith(DENIED);
  });
});
