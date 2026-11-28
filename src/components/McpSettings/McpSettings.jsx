import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import { CONNECT_MCP, DISABLE_MCP, REVOKE_MCP_CLIENT } from '../../graphql/mutations';
import { VIEWER } from '../../graphql/queries';
import { activeServer } from '../../servers/serverStore';
import { formatDate } from '../../utils/format';
import Button from '../Button/Button';
import CopyField from '../CopyField/CopyField';
import Dialog from '../Dialog/Dialog';
import Icon from '../Icon/Icon';
import SettingsSection from '../SettingsSection/SettingsSection';
import styles from './McpSettings.module.css';

const refetch = { refetchQueries: [{ query: VIEWER }], awaitRefetchQueries: true };

/** The address MCP clients are given: the chosen server's `/mcp`, else this page's origin's. */
export function mcpAddress(base = activeServer()?.url ?? window.location.origin) {
  return `${base}/mcp`;
}

export function mcpOf(user) {
  return user?.extensions.nodes.find((e) => e.extension === 'MCP') ?? null;
}

/** Claude Code's command: it registers and signs in through OAuth on first use. */
export function claudeCodeCommand(address) {
  return `claude mcp add --transport http klapz ${address}`;
}

/** The applications the user approved, each a grant of the MCP connection. */
function Approved({ user, grants }) {
  const { t } = useTranslation();
  const [revoke, revoking] = useMutation(REVOKE_MCP_CLIENT, refetch);
  const [pending, setPending] = useState(null);
  if (!grants.length) {
    return <p className={styles.muted}>{t('No application yet: add the server to an assistant and approve it when it asks.')}</p>;
  }
  return (
    <ul className={styles.devices}>
      {grants.map((grant) => (
        <li key={grant.deviceId} className={styles.device}>
          <Icon name="spark" size={18} />
          <div className={styles.deviceInfo}>
            <strong>{grant.deviceName}</strong>
            <span>
              {grant.client} · {t('Last used on {{date}}', { date: formatDate(grant.signedInAt) })}
            </span>
          </div>
          <Button
            size="sm"
            variant="danger"
            loading={revoking.loading && pending === grant.deviceId}
            onClick={async () => {
              setPending(grant.deviceId);
              try {
                await revoke({ variables: { userId: user.id, deviceId: grant.deviceId } });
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

/**
 * Lets the user's AI assistants reach the server through the Model Context Protocol: the
 * address to add, the applications approved through OAuth, and the connection on and off.
 */
export default function McpSettings({ session }) {
  const { t } = useTranslation();
  const { user } = session;
  const [connect, connecting] = useMutation(CONNECT_MCP, refetch);
  const [disable, disabling] = useMutation(DISABLE_MCP, refetch);
  const [confirmOff, setConfirmOff] = useState(false);
  const [failure, setFailure] = useState(null);
  if (!user) return null;

  const mcp = mcpOf(user);
  const enabled = !!mcp?.enabled;
  const address = mcpAddress();
  const run = async (mutate) => {
    setFailure(null);
    try {
      await mutate({ variables: { userId: user.id } });
    } catch (err) {
      setFailure(/not found/i.test(err.message) ? t('You are not allowed to do this.') : err.message);
    }
  };

  return (
    <div className={styles.stack}>
      <SettingsSection
        title={t('AI assistants (MCP)')}
        description={t('Let an assistant such as Claude browse your libraries and act on them for you, through the Model Context Protocol. It reads and changes what you can, nothing more.')}
        aside={
          <span className={styles.badge} data-on={enabled || undefined}>
            {enabled ? t('Enabled') : t('Off')}
          </span>
        }
      >
        {failure && (
          <p className={styles.failure} role="alert">
            {failure}
          </p>
        )}
        <ol className={styles.steps}>
          <li>
            <span>{t('In Claude, open Settings › Connectors, add a custom connector and paste this address:')}</span>
            <CopyField label={t('Server address')} value={address} />
          </li>
          <li>
            <span>{t('With Claude Code, run:')}</span>
            <CopyField label={t('Claude Code')} value={claudeCodeCommand(address)} multiline />
          </li>
          <li>
            <span>{t('The assistant opens this server to ask you: sign in and allow it.')}</span>
            <span className={styles.muted}>{t('It asks you before running anything that changes the server.')}</span>
          </li>
        </ol>
        <p className={styles.muted}>
          {t('The address must be one the assistant reaches over HTTPS: from outside your network, use the domain or tunnel that leads to this server.')}
        </p>
        <div className={styles.actions}>
          {enabled ? (
            <Button size="sm" variant="danger" onClick={() => setConfirmOff(true)}>
              {t('Disable MCP')}
            </Button>
          ) : (
            <Button variant="accent" icon="check" loading={connecting.loading} onClick={() => run(connect)}>
              {t('Enable MCP')}
            </Button>
          )}
        </div>
      </SettingsSection>

      {enabled && (
        <SettingsSection title={t('Approved applications')} description={t('Each keeps its own access. Revoke one and it must ask you again.')}>
          <Approved user={user} grants={mcp?.devices ?? []} />
        </SettingsSection>
      )}

      <Dialog
        open={confirmOff}
        onClose={() => setConfirmOff(false)}
        title={t('Disable MCP?')}
        description={t('Every approved application loses its access. Approving one again turns MCP back on.')}
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirmOff(false)}>
              {t('Cancel')}
            </Button>
            <Button
              variant="danger"
              loading={disabling.loading}
              onClick={async () => {
                await run(disable);
                setConfirmOff(false);
              }}
            >
              {t('Disable')}
            </Button>
          </>
        }
      />
    </div>
  );
}
