import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import Button from '../../components/Button/Button';
import Icon from '../../components/Icon/Icon';
import Logo from '../../components/Logo/Logo';
import SessionGate from '../../components/SessionGate/SessionGate';
import Spinner from '../../components/Spinner/Spinner';
import { APPROVE_MCP_CLIENT, DECLINE_MCP_CLIENT } from '../../graphql/mutations';
import { MCP_CLIENT } from '../../graphql/queries';
import { usePageTitle } from '../../hooks/usePageTitle';
import { useViewer } from '../../hooks/useViewer';
import { activeServer, saveServer } from '../../servers/serverStore';
import styles from '../AuthPage/AuthPage.module.css';
import own from './OAuthPage.module.css';

/** The authorization request's parameters the official API takes back, from the address. */
export function authorizationRequest(params) {
  return {
    clientId: params.get('client_id') ?? '',
    redirectUri: params.get('redirect_uri') ?? '',
    state: params.get('state'),
    codeChallenge: params.get('code_challenge'),
    codeChallengeMethod: params.get('code_challenge_method'),
  };
}

/**
 * Where the answer to a client leads: the address to send the browser to, or why the page
 * stays. MCP not enabled for the user (`disabled`) stops here too, with the way back to the
 * client, which is then told the access was denied.
 */
export function answerOutcome(payload) {
  const refusal = payload?.userErrors?.[0];
  if (refusal?.code === 'EXTENSION_DISABLED') return { disabled: true, redirectTo: payload.redirectTo ?? null };
  if (payload?.redirectTo) return { redirectTo: payload.redirectTo };
  return { failure: refusal?.message ?? null };
}

/**
 * The page a client's sign-in opens: this server's own `/oauth/authorize` sends the browser
 * here, so the app talks to the server that served it, whichever one it was set to.
 */
function useOwnServer() {
  const origin = window.location.origin;
  const [ready, setReady] = useState(() => activeServer()?.url === origin);
  useEffect(() => {
    if (ready) return;
    saveServer({ url: origin, input: origin, name: window.location.host }, { activate: true });
    setReady(true);
  }, [origin, ready]);
  return ready;
}

function Consent({ request }) {
  const { t } = useTranslation();
  const { user } = useViewer();
  const { data, loading, error } = useQuery(MCP_CLIENT, {
    variables: { clientId: request.clientId, redirectUri: request.redirectUri },
    skip: !request.clientId || !request.redirectUri,
  });
  const [approve, approving] = useMutation(APPROVE_MCP_CLIENT);
  const [decline, declining] = useMutation(DECLINE_MCP_CLIENT);
  const [failure, setFailure] = useState(null);
  const [disabled, setDisabled] = useState(null);

  if (loading) return <Spinner />;
  const client = data?.mcpClient;
  // Nothing may be sent to an address the client did not register: the request stops here.
  if (!client) {
    return (
      <>
        <h1 className={styles.title}>{t('This request cannot be accepted')}</h1>
        <p className={styles.lead}>
          {error?.message ?? t('The application asking is unknown to this server, or asked to be answered at an address it did not register.')}
        </p>
      </>
    );
  }

  const answer = async (mutate, field) => {
    setFailure(null);
    try {
      const { data: answered } = await mutate({ variables: { input: request } });
      const outcome = answerOutcome(answered?.[field]);
      if (outcome.disabled) setDisabled(outcome);
      else if (outcome.redirectTo) window.location.assign(outcome.redirectTo);
      else setFailure(outcome.failure ?? t('The request was refused.'));
    } catch (err) {
      setFailure(err.message);
    }
  };

  if (disabled) {
    return (
      <>
        <span className={own.badge}>
          <Icon name="lock" size={28} />
        </span>
        <h1 className={styles.title}>{t('MCP is not enabled for your account')}</h1>
        <p className={styles.lead}>
          {t('An owner of the server has not enabled MCP for your account, so this application cannot be approved.')}
        </p>
        {disabled.redirectTo && (
          <div className={own.actions}>
            <Button variant="accent" onClick={() => window.location.assign(disabled.redirectTo)}>
              {t('Back to {{name}}', { name: client.name })}
            </Button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <span className={own.badge}>
        <Icon name="spark" size={28} />
      </span>
      <h1 className={styles.title}>{t('Allow {{name}} to use your account?', { name: client.name })}</h1>
      <p className={styles.lead}>
        {t('{{name}} will act as {{username}} on this server: it reads and changes what you can, nothing more.', {
          name: client.name,
          username: user.username,
        })}
      </p>
      <ul className={own.facts}>
        <li>
          <Icon name="globe" size={18} />
          <span>
            {t('You will be sent back to')} <strong>{client.redirectHost}</strong>
          </span>
        </li>
        <li>
          <Icon name="lock" size={18} />
          <span>{t('You can revoke this access at any time in Settings › AI assistants.')}</span>
        </li>
      </ul>
      {failure && (
        <p className={styles.error} role="alert">
          <Icon name="info" size={18} />
          {failure}
        </p>
      )}
      <div className={own.actions}>
        <Button variant="ghost" loading={declining.loading} disabled={approving.loading} onClick={() => answer(decline, 'declineMcpClient')}>
          {t('Deny')}
        </Button>
        <Button variant="accent" icon="check" loading={approving.loading} disabled={declining.loading} onClick={() => answer(approve, 'approveMcpClient')}>
          {t('Allow')}
        </Button>
      </div>
    </>
  );
}

/** /oauth/authorize — an MCP client asking the signed-in user for access to the server. */
export default function OAuthPage() {
  const { t } = useTranslation();
  usePageTitle(t('Authorize an application'));
  const [params] = useSearchParams();
  const ready = useOwnServer();
  if (!ready) return <Spinner fullPage />;
  const request = authorizationRequest(params);
  return (
    <SessionGate>
      <div className={styles.page}>
        <div className={styles.glow} aria-hidden="true" />
        <main className={styles.card}>
          <span className={styles.logo}>
            <Logo />
          </span>
          {params.get('response_type') === 'code' ? (
            <Consent request={request} />
          ) : (
            <>
              <h1 className={styles.title}>{t('This request cannot be accepted')}</h1>
              <p className={styles.lead}>{t('The application asked for something this server does not grant.')}</p>
            </>
          )}
        </main>
      </div>
    </SessionGate>
  );
}
