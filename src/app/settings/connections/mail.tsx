import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { buildConfig, problemText } from '@/integrations/mail-logic';
import { checkMail, forgetMail, mailAvailable, mailConfig, saveMail } from '@/integrations/mail';
import { Page } from '@/features/settings/Page';
import { st } from '@/features/settings/registry-text';
import { useSettings } from '@/features/settings/useSettings';
import { Button, Row, Section } from '@/features/settings/ui';
import { t } from '@/i18n';
import { AppText, TextField } from '@/ui';

/**
 * Settings → Connections → Mail: your own mailbox over IMAP and SMTP (opt-in, off by default).
 * The servers, user name and app password typed here go to the phone's secure keystore; the phone
 * connects to those servers only, encrypted (integrations/mail.ts). Android only.
 */
export default function MailSettings() {
  const { s, set } = useSettings();
  const [server, setServer] = useState('');
  const [smtp, setSmtp] = useState('');
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const available = Platform.OS === 'android' && mailAvailable();

  useEffect(() => {
    void mailConfig().then((c) => {
      if (!c) return;
      setServer(c.host === '' ? '' : `${c.host}${c.port === 993 ? '' : `:${c.port}`}`);
      setSmtp(`${c.smtpHost}${c.smtpPort === 465 ? '' : `:${c.smtpPort}`}`);
      setUser(c.user);
      setSaved(true);
    });
  }, []);

  const save = async () => {
    // The saved password is never shown again: an empty box keeps it.
    const old = await mailConfig();
    const built = buildConfig({
      server,
      user,
      pass: pass || old?.pass || '',
      smtpServer: smtp,
    });
    if (!built.ok) {
      setNote(built.why);
      return;
    }
    setBusy(true);
    setNote(t('Checking…'));
    const r = await checkMail(built.config);
    setBusy(false);
    if (!r.ok) {
      setNote(problemText(r));
      return;
    }
    await saveMail(built.config);
    setPass('');
    setSaved(true);
    set({ mail: true });
    setNote(t('Connected. Mail is on: ask about your mail in the chat.'));
  };

  const forget = async () => {
    await forgetMail();
    set({ mail: false });
    setServer('');
    setSmtp('');
    setUser('');
    setPass('');
    setSaved(false);
    setNote(t('The mail settings and password were removed from this phone.'));
  };

  return (
    <Page title="Mail">
      <Section title="Mail">
        <AppText>
          {t(
            'Ask Sidekick to read your newest mail, find a message, or write a draft, using your own mailbox.',
          )}
        </AppText>
        {available ? null : (
          <AppText variant="bodySmall" tone="muted">
            {t('Mail works on Android only for now: this phone cannot connect a mailbox.')}
          </AppText>
        )}
        <AppText variant="bodySmall" tone="muted">
          {t(
            'Sidekick connects to the servers you type below and to nothing else, always encrypted, and only while you ask. Your mail is read on this phone and is not kept; the password stays in the secure keystore, not in exports or backups. Nothing is sent or saved to your mailbox until you tap Send or Save to Drafts on the card showing the mail.',
          )}
        </AppText>
        <Row
          {...st('mail')}
          value={s.mail}
          disabled={!saved || !available}
          onChange={(v) => set({ mail: v })}
        />
        <TextField
          label="Incoming mail server (IMAP)"
          value={server}
          onChangeText={setServer}
          placeholder="imap.example.org"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <TextField
          label="Outgoing mail server (SMTP), if different"
          value={smtp}
          onChangeText={setSmtp}
          placeholder="smtp.example.org"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <TextField
          label="User name"
          value={user}
          onChangeText={setUser}
          placeholder="your email address"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
        />
        <TextField
          label="App password"
          value={pass}
          onChangeText={setPass}
          placeholder={saved ? 'Saved (type to replace)' : 'Paste the app password'}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
        />
        <AppText variant="bodySmall" tone="muted">
          {t(
            'Use an app password made in your mail account’s security page, not your main password. Port 993 (SSL/TLS) is used for incoming mail unless you add another, such as imap.example.org:993; outgoing uses 465, or add :587 for STARTTLS.',
          )}
        </AppText>
        <Button
          title={busy ? 'Checking…' : 'Save and check'}
          disabled={busy || !available || !server.trim() || !user.trim() || (!pass && !saved)}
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
