import { useEffect, useState } from 'react';

import {
  checkHomeAssistant,
  forgetHomeAssistant,
  homeAssistantConfig,
  saveHomeAssistant,
} from '@/integrations/home-assistant';
import { normaliseAddress, problemText } from '@/integrations/home-assistant-logic';
import { Page } from '@/features/settings/Page';
import { useSettings } from '@/features/settings/useSettings';
import { Button, Row, Section } from '@/features/settings/ui';
import { AppText, TextField } from '@/ui';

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
  const url = normaliseAddress(address);
  const bad = address.trim() !== '' && url === null;

  const save = async () => {
    // The saved token is never shown again: an empty box keeps it.
    const old = await homeAssistantConfig();
    const useToken = token.trim() || old?.token || '';
    if (!url || !useToken) return;
    setBusy(true);
    setNote('Checking…');
    const problem = await checkHomeAssistant({ url, token: useToken });
    setBusy(false);
    if (problem) {
      setNote(problemText(problem));
      return;
    }
    await saveHomeAssistant(url, useToken);
    setToken('');
    setSaved(true);
    set({ smartHome: true });
    setNote('Connected. Smart home is on.');
  };

  const forget = async () => {
    await forgetHomeAssistant();
    set({ smartHome: false });
    setAddress('');
    setToken('');
    setSaved(false);
    setNote('The address and token were removed from this phone.');
  };

  return (
    <Page title="Smart home">
      <Section title="Smart home">
        <AppText>
          Switch lights, heating and other devices by asking, through your own Home Assistant box on
          your Wi-Fi.
        </AppText>
        <AppText variant="bodySmall" tone="muted">
          What is sent: your command, or a request for your device list, with the access token, to
          the address below and nowhere else. Nothing goes to any cloud. Unlocking a door, disarming
          an alarm or opening a garage always asks you to confirm first.
        </AppText>
        <Row
          label="Use my smart home"
          hint="Off: Sidekick never contacts your Home Assistant box."
          value={s.smartHome}
          disabled={!saved}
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
            That is not an address. Use the one you open Home Assistant with in your browser.
          </AppText>
        ) : null}
        <TextField
          label="Long-lived access token"
          value={token}
          onChangeText={setToken}
          placeholder={saved ? 'Saved (type to replace)' : 'Paste the token'}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
        />
        <AppText variant="bodySmall" tone="muted">
          Make the token in Home Assistant: your profile, Security, Long-lived access tokens. The
          address and token are kept in this phone’s secure keystore and are not in exports or
          backups.
        </AppText>
        <Button
          title={busy ? 'Checking…' : 'Save and check'}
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
