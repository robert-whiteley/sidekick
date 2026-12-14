import { useState } from 'react';

import { integrationsNative, type NotificationApp, notificationApps } from '@/integrations/native';
import { AppText, Section } from '@/ui';
import { Row } from './ui';
import { t } from '@/i18n';

/**
 * Which apps' notifications Sidekick may read (NotificationRules.kt): one switch per app that has
 * posted a notification, on = Sidekick may read it. The same list applies to reading aloud, the
 * notifications memory source and routines. Off apps are never read, kept or summarised.
 */
export function NotificationApps() {
  const [apps, setApps] = useState<NotificationApp[]>(notificationApps);
  if (!integrationsNative()?.notificationApps) return null;
  return (
    <Section title="Apps Sidekick may read">
      <AppText variant="bodySmall" tone="muted">
        {t(
          'Turn an app off and Sidekick never reads, keeps or summarises its notifications, and cannot reply to or clear them. Notifications an app marks as private on the lock screen, and authenticator and password apps, are left alone. Apps appear here after they first post a notification.',
        )}
      </AppText>
      {apps.length === 0 ? (
        <AppText variant="bodySmall" tone="muted">
          {t('No apps yet.')}
        </AppText>
      ) : (
        apps.map((a) => (
          <Row
            key={a.pkg}
            label={a.app}
            value={!a.blocked}
            onChange={(on) => {
              integrationsNative()?.setNotificationAppBlocked?.(a.pkg, !on);
              setApps(notificationApps());
            }}
          />
        ))
      )}
    </Section>
  );
}
