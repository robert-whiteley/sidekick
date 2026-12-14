import { useEffect, useState } from 'react';

import {
  checkHomeAssistant,
  forgetHomeAssistant,
  homeAssistantConfig,
  saveHomeAssistant,
} from '@/integrations/home-assistant';
import { normaliseAddress, problemText } from '@/integrations/home-assistant-logic';
import { homeKitAvailable, homeKitStatus } from '@/integrations/homekit';
import { Page } from '@/features/settings/Page';
import { st } from '@/features/settings/registry-text';
import { useSettings } from '@/features/settings/useSettings';
import { Button, Row, Section } from '@/features/settings/ui';
import { AppText, TextField } from '@/ui';
import { t } from '@/i18n';

/**
 * Settings → Connections → Smart home: the user's own Home Assistant box (opt-in, off by
 * default). The address and token typed here go to the phone's secure keystore; requests go to
 * that address only (integrations/home-assistant.ts).
 */
export default function SmartHomeSettings() {
  const { s, set } = useSettings();
  const [address, setAddress] = useState('');
  const [token, setToken] = useState('');
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void homeAssistantConfig().then((c) => {
      if (!c) return;
      setAddress(c.url);
      setSaved(true);
    });
  }, []);
  const apple = homeKitAvailable();
  const url = normaliseAddress(address);
  const bad = address.trim() !== '' && url === null;

  const save = async () => {
    // The saved token is never shown again: an empty box keeps it.
    const old = await homeAssistantConfig();
    const useToken = token.trim() || old?.token || '';
    if (!url || !useToken) return;
    setBusy(true);
    setNote(t('Checking…'));
    const problem = await checkHomeAssistant({ url, token: useToken });
    setBusy(false);
    if (problem) {
      setNote(t(problemText(problem)));
      return;
    }
    await saveHomeAssistant(url, useToken);
    setToken('');
    setSaved(true);
    set({ smartHome: true });
    setNote(t('Connected. Smart home is on.'));
  };

  const forget = async () => {
    await forgetHomeAssistant();
    set({ smartHome: false });
    setAddress('');
    setToken('');
    setSaved(false);
    setNote(t('The address and token were removed from this phone.'));
  };

  return (
    <Page title="Smart home">
      <Section title="Smart home">
        <AppText>
          {apple
            ? t(
                'Switch lights, heating and other devices by asking, through Apple Home on this iPhone, or through your own Home Assistant box on your Wi-Fi (the box is used when you enter one).',
              )
            : t(
                'Switch lights, heating and other devices by asking, through your own Home Assistant box on your Wi-Fi.',
              )}
        </AppText>
        {apple ? (
          <AppText variant="bodySmall" tone="muted">
            {homeKitStatus() === 'ok'
              ? t(
                  'Apple Home: the first time you ask, iPhone asks whether Sidekick may use your home. Commands go from this iPhone to your accessories through Apple Home and nowhere else.',
                )
              : t(
                  'Apple Home is blocked for Sidekick: allow it under Settings → Privacy & Security → HomeKit.',
                )}
          </AppText>
        ) : null}
        <AppText variant="bodySmall" tone="muted">
          {t(
            'What is sent: your command, or a request for your device list, with the access token, to the address below and nowhere else. Nothing goes to any cloud. Unlocking a door, disarming an alarm or opening a garage always asks you to confirm first.',
          )}
        </AppText>
        <Row
          {...st('smart_home')}
          value={s.smartHome}
          disabled={!saved && !apple}
          onChange={(v) => set({ smartHome: v })}
        />
        <TextField
          label="Address of your Home Assistant box"
          value={address}
          onChangeText={setAddress}
          placeholder="homeassistant.local:8123"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        {bad ? (
          <AppText variant="bodySmall" tone="muted">
            {t('That is not an address. Use the one you open Home Assistant with in your browser.')}
          </AppText>
        ) : null}
        <TextField
          label="Long-lived access token"
          value={token}
          onChangeText={setToken}
          placeholder={saved ? t('Saved (type to replace)') : t('Paste the token')}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
        />
        <AppText variant="bodySmall" tone="muted">
          {t(
            'Make the token in Home Assistant: your profile, Security, Long-lived access tokens. The address and token are kept in this phone’s secure keystore and are not in exports or backups.',
          )}
        </AppText>
        <Button
          title={busy ? t('Checking…') : t('Save and check')}
          disabled={busy || !url || (!token.trim() && !saved)}
          onPress={() => void save()}
        />
        {saved ? (
          <Button title="Remove from this phone" danger onPress={() => void forget()} />
        ) : null}
        {note ? (
          <AppText variant="bodySmall" tone="muted">
            {note}
          </AppText>
        ) : null}
      </Section>
    </Page>
  );
}
