import { describe, expect, it } from 'vitest';
import { authorizationRequest } from './OAuthPage';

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
