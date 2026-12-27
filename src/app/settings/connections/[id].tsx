import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { readDeviceProfile } from '@/engine/device-profile';
import { connectGoogleResult, forgetGoogle, googleAvailable } from '@/integrations/google';
import { isOn, onPrefsChange, setSwitch } from '@/integrations/prefs';
import { integration } from '@/integrations/registry';
import { callLogMissing } from '@/integrations/sms';
import { integrationAvailability, shownIntegration } from '@/features/settings/connections-logic';
import { AccessRow } from '@/features/settings/AccessRow';
import { NotificationApps } from '@/features/settings/NotificationApps';
import { Page } from '@/features/settings/Page';
import { st } from '@/features/settings/registry-text';
import { switchSettingId } from '@/engine/settings-registry';
import { Row, Section } from '@/features/settings/ui';
import { AppText, useOnScreen } from '@/ui';
import { t } from '@/i18n';

export default function ConnectionSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const found = integration(id);
  const item = found && shownIntegration(found, callLogMissing());
  const [, bump] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  useOnScreen('status:connection-error', problem && `Error: ${problem}`);
  useEffect(() => onPrefsChange(() => bump((n) => n + 1)), []);
  if (!item) {
    return (
      <Page title="Connection">
        <AppText variant="bodySmall" tone="muted">
          {t('Not found.')}
        </AppText>
      </Page>
    );
  }
  const profile = readDeviceProfile();
  const a = integrationAvailability(item, profile, googleAvailable());
  const needs = profile.platform === 'ios' ? (item.needsIphone ?? item.needs) : item.needs;
  return (
    <Page title={item.name}>
      <Section title={item.name}>
        {/* Unavailable on iPhone: the Android description would only list what isn't there. */}
        {a.available || profile.platform !== 'ios' ? (
          <AppText>
            {t(
              profile.platform === 'ios'
                ? (item.descriptionIphone ?? item.description)
                : item.description,
            )}
          </AppText>
        ) : null}
        {!a.available && (
          <AppText variant="bodySmall" tone="muted">
            {a.why ? t(a.why) : ''}
          </AppText>
        )}
        {a.available &&
          item.switches
            .filter((sw) => !a.only || a.only.includes(sw.id))
            .map((sw) => (
              <Row
                key={sw.id}
                {...st(switchSettingId(item.id, sw.id))}
                label={sw.label}
                hint={undefined}
                value={isOn(item.id, sw.id)}
                onChange={(v) => {
                  // Google features ask Google's own consent for just that access first.
                  setProblem(null);
                  if (v && item.google) {
                    void connectGoogleResult(item.google).then((r) =>
                      setProblem(r.ok ? null : r.why),
                    );
                  } else {
                    setSwitch(item.id, sw.id, v);
                    // Off: the saved sign-in for that access is removed (iPhone keeps one).
                    if (!v && item.google) void forgetGoogle(item.google);
                  }
                }}
              />
            ))}
        {problem ? (
          <AppText variant="bodySmall" tone="danger">
            {problem}
          </AppText>
        ) : null}
        {a.available ? item.access?.map((x) => <AccessRow key={x} id={x} />) : null}
        {a.available && needs ? (
          <AppText variant="bodySmall" tone="muted">
            {t('Needs: {needs}', { needs: t(needs) })}
          </AppText>
        ) : null}
      </Section>
      {a.available && item.id === 'notifications' ? <NotificationApps /> : null}
    </Page>
  );
}
