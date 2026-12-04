import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import { CREATE_MCP_TOKEN, REVOKE_MCP_CLIENT } from '../../graphql/mutations';
import { VIEWER } from '../../graphql/queries';
import { activeServer } from '../../servers/serverStore';
import { formatDate } from '../../utils/format';
import Button from '../Button/Button';
import CopyField from '../CopyField/CopyField';
import Icon from '../Icon/Icon';
import SettingsSection from '../SettingsSection/SettingsSection';
import TextField from '../TextField/TextField';
import styles from './McpSettings.module.css';

const refetchViewer = [{ query: VIEWER }];

/** The address MCP clients are given: the chosen server's `/mcp`, else this page's origin's. */
export function mcpAddress(base = activeServer()?.url ?? window.location.origin) {
  return `${base}/mcp`;
}

export function mcpOf(user) {
  return user?.extensions.nodes.find((e) => e.extension === 'MCP') ?? null;
}

/** Claude Code's command, the token sent as a header with each request. */
export function claudeCodeCommand(address, token) {
  return `claude mcp add --transport http klapz ${address} --header "Authorization: Bearer ${token}"`;
}

/** The configuration of clients that take one in JSON (Cursor, VS Code, MCP Inspector…). */
export function jsonConfig(address, token) {
  const klapz = { type: 'http', url: address, headers: { Authorization: `Bearer ${token}` } };
  return JSON.stringify({ mcpServers: { klapz } }, null, 2);
}

/**
 * A user's MCP clients, each with its Revoke button: personal tokens, and the applications
 * approved through OAuth (`client` the host they were sent back to).
 */
export function McpClients({ userId, devices, refetchQueries, onError }) {
  const { t } = useTranslation();
  const [revoke, revoking] = useMutation(REVOKE_MCP_CLIENT, { refetchQueries, awaitRefetchQueries: true });
  const [pending, setPending] = useState(null);
  return (
    <ul className={styles.devices}>
      {devices.map((device) => (
        <li key={device.deviceId} className={styles.device}>
          <Icon name={device.client ? 'spark' : 'lock'} size={18} />
          <div className={styles.deviceInfo}>
            <strong>{device.deviceName}</strong>
            <span>
              {[
                device.client || t('Personal token'),
                device.client
                  ? t('Approved on {{date}}', { date: formatDate(device.createdAt) })
                  : t('Created on {{date}}', { date: formatDate(device.createdAt) }),
                device.lastUsedAt ? t('Last used on {{date}}', { date: formatDate(device.lastUsedAt) }) : t('Never used'),
              ].join(' · ')}
            </span>
          </div>
          <Button
            size="sm"
            variant="danger"
            loading={revoking.loading && pending === device.deviceId}
            onClick={async () => {
              setPending(device.deviceId);
              try {
                await revoke({ variables: { userId, deviceId: device.deviceId } });
              } catch (err) {
                onError?.(err);
              } finally {
                setPending(null);
              }
            }}
          >
            {t('Revoke')}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** Names a client and creates its token. */
function TokenForm({ onCreated }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [failure, setFailure] = useState(null);
  // The token comes back once: the list refreshing must not hold it up, nor lose it by failing.
  const [create, creating] = useMutation(CREATE_MCP_TOKEN, { refetchQueries: refetchViewer });

  const refusalText = (refusal) => {
    if (refusal?.code === 'INVALID_NAME') return t('Give the client a name of 1 to 64 characters.');
    if (refusal?.code === 'EXTENSION_DISABLED') return t('An owner of the server has not enabled MCP for your account.');
    return refusal?.message ?? t('The token was not created.');
  };

  const submit = async (e) => {
    e.preventDefault();
    setFailure(null);
    try {
      const { data } = await create({ variables: { input: { name: name.trim() } } });
      const payload = data?.createMcpToken;
      if (!payload?.token) {
        setFailure(refusalText(payload?.userErrors?.[0]));
        return;
      }
      setName('');
      onCreated({ name: payload.device?.deviceName ?? name.trim(), token: payload.token });
    } catch (err) {
      setFailure(err.message);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className={styles.form}>
        <TextField
          className={styles.grow}
          label={t('Name this client')}
          placeholder={t('Claude Code on my laptop')}
          autoComplete="off"
          maxLength={64}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" variant="accent" icon="plus" loading={creating.loading}>
          {t('Create token')}
        </Button>
      </div>
      {failure && (
        <p className={styles.error} role="alert">
          {failure}
        </p>
      )}
    </form>
  );
}

/** The token just created, shown this once, and what to paste into the client. */
function CreatedToken({ address, created, onDone }) {
  const { t } = useTranslation();
  return (
    <div className={styles.created}>
      <p className={styles.warning}>
        <Icon name="lock" size={15} />
        <span>{t('Copy this token now: it will not be shown again.')}</span>
      </p>
      <CopyField label={t('Token for {{name}}', { name: created.name })} value={created.token} />
      <CopyField label={t('Claude Code')} value={claudeCodeCommand(address, created.token)} multiline />
      <CopyField
        label={t('JSON configuration (Cursor, VS Code, MCP Inspector…)')}
        value={jsonConfig(address, created.token)}
        multiline
      />
      <div className={styles.actions}>
        <Button variant="accent" icon="check" onClick={onDone}>
          {t('Done')}
        </Button>
      </div>
    </div>
  );
}

/**
 * Lets the user's AI assistants reach the server through the Model Context Protocol, once an
 * owner has enabled it for them: the address to add, a personal token for each client, and
 * the clients connected, tokens and applications approved through OAuth.
 */
export default function McpSettings({ session }) {
  const { t } = useTranslation();
  const { user } = session;
  const [created, setCreated] = useState(null);
  const [failure, setFailure] = useState(null);
  if (!user) return null;

  const mcp = mcpOf(user);
  const enabled = !!mcp?.enabled;
  const devices = mcp?.devices ?? [];
  const address = mcpAddress();
  const title = t('AI assistants (MCP)');
  const description = t('Let an assistant such as Claude browse your libraries and act on them for you, through the Model Context Protocol. It reads and changes what you can, nothing more.');
  const badge = (
    <span className={styles.badge} data-on={enabled || undefined}>
      {enabled ? t('Enabled') : t('Off')}
    </span>
  );

  if (!enabled) {
    return (
      <SettingsSection title={title} description={description} aside={badge}>
        <p className={styles.notice}>{t('MCP access is not enabled for your account. Ask an owner of the server to enable it.')}</p>
      </SettingsSection>
    );
  }

  return (
    <div className={styles.stack}>
      <SettingsSection title={title} description={description} aside={badge}>
        <ol className={styles.steps}>
          <li>
            <span>{t('Give your client this address:')}</span>
            <CopyField label={t('Server address')} value={address} />
          </li>
          <li>
            <span>{t('Create a token for it: the client sends it with each request.')}</span>
            {created ? (
              <CreatedToken address={address} created={created} onDone={() => setCreated(null)} />
            ) : (
              <TokenForm onCreated={setCreated} />
            )}
          </li>
        </ol>
        <p className={styles.muted}>
          {t('Clients that sign in through OAuth, such as Claude on the web (Settings › Connectors), need no token: add the address alone, then sign in and allow the client when it opens this server.')}
        </p>
        <p className={styles.muted}>
          {t('Reading and changing are separate tools: you can let the client read freely and still confirm each change.')}
        </p>
        <p className={styles.muted}>
          {t('The address must be one the assistant reaches over HTTPS: from outside your network, use the domain or tunnel that leads to this server.')}
        </p>
      </SettingsSection>

      <SettingsSection title={t('Connected clients')} description={t('Each keeps its own access. Revoke one and it opens nothing more.')}>
        {failure && (
          <p className={styles.failure} role="alert">
            {failure}
          </p>
        )}
        {devices.length ? (
          <McpClients userId={user.id} devices={devices} refetchQueries={refetchViewer} onError={(err) => setFailure(err.message)} />
        ) : (
          <p className={styles.muted}>{t('No client yet: create a token for one, or add the address to a client that signs in through OAuth.')}</p>
        )}
      </SettingsSection>
    </div>
  );
}
