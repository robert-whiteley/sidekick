import { useEffect, useState, useSyncExternalStore } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';

import { t, tx } from '@/i18n';
import { type Draft, drafts, holdDraft, runAction } from '@/engine/actions';
import { fileCardNote } from '@/integrations/share';
import { requestForDraft } from '@/engine/approval-logic';
import { extraLines } from '@/integrations/calendar-logic';
import { goneSnapshot, isGone, onGone, openItem } from '@/integrations/open-item';
import { sendsAtText } from '@/integrations/schedule-logic';
import { sizeLabel, type ShareItem } from '@/integrations/share-logic';
import type { ChatTheme as Theme } from './theme';
import { AppText, Button, radius, space, TextField } from '@/ui';

/** The editable text of a draft: the message, email body or event title. */
function mainText(d: Draft): string {
  switch (d.kind) {
    case 'message':
      return d.fields.text;
    case 'email':
      return d.fields.body;
    case 'event':
      return d.fields.title;
    case 'call':
    case 'lens':
      return '';
  }
}

function detail(d: Draft): string {
  switch (d.kind) {
    case 'email':
      return d.fields.subject ? t('Subject: {subject}', { subject: d.fields.subject }) : '';
    case 'event': {
      const s = new Date(d.fields.start);
      const extra = extraLines(d.fields, Platform.OS === 'android');
      const base = d.fields.allDay
        ? s.toLocaleDateString()
        : `${s.toLocaleDateString()} ${s.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${d.fields.location ? ` · ${d.fields.location}` : ''}`;
      return [base, ...extra].join('\n');
    }
    default:
      return '';
  }
}

/** The photos and files that go with a message or email. */
const filesOf = (d: Draft): ShareItem[] =>
  d.kind === 'message' || d.kind === 'email' ? (d.fields.attachments ?? []) : [];

/** Every attachment as it will arrive: a thumbnail for a picture, the name and size for any. */
function Attachments({ items, theme }: { items: ShareItem[]; theme: Theme }) {
  return (
    <View style={styles.files}>
      {items.map((i) => (
        <View key={i.path} style={styles.file}>
          {i.mime.startsWith('image/') ? (
            <Image
              source={{ uri: `file://${i.path}` }}
              style={styles.thumb}
              accessibilityLabel={t('Photo {name}', { name: i.name })}
            />
          ) : null}
          <AppText variant="bodySmall" style={{ color: theme.text, flexShrink: 1 }}>
            {i.name} ({sizeLabel(i.bytes)})
          </AppText>
        </View>
      ))}
    </View>
  );
}

const ACTION: Record<Draft['kind'], string> = {
  message: tx('Send'),
  email: tx('Send'),
  event: tx('Add'),
  call: tx('Call'),
  lens: tx('Search with Google Lens'),
};

const STATUS: Record<Draft['status'], string> = {
  draft: '',
  queued: tx('Waiting for internet: sends by itself'),
  sent: tx('Done'),
  failed: tx("Didn't work"),
  cancelled: tx('Cancelled'),
};

/** A phone action waiting for the user's OK: nothing is sent until Send is tapped. */
export function DraftCard({ id, theme }: { id: string; theme: Theme }) {
  const [d, setD] = useState(() => drafts.get(id));
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(() => (d ? mainText(d) : ''));
  useEffect(() => drafts.subscribe(() => setD(drafts.get(id))), [id]);
  // The event it added, deleted since: "Open in Calendar" would open nothing, so it goes, as
  // the chat's own buttons do (it stayed on the card: phone, vc16).
  useSyncExternalStore(onGone, goneSnapshot);
  // The countdown ("Sending in 4 s") ticks while a draft is about to send by itself; a
  // scheduled one's "sends at" line only needs the minute. Nothing ticks once the countdown is
  // over (it used to redraw twice a second for as long as the card stayed in the chat).
  const [now, setNow] = useState(() => Date.now());
  const counting = !!d?.sendAt && d.status === 'draft' && d.sendAt > now;
  const scheduledOpen = !!d?.scheduledAt && d.status === 'draft';
  useEffect(() => {
    if (!counting && !scheduledOpen) return;
    const t = setInterval(() => setNow(Date.now()), counting ? 500 : 30_000);
    return () => clearInterval(t);
  }, [counting, scheduledOpen]);
  if (!d) return null;
  const left = d.sendAt && d.status === 'draft' ? Math.ceil((d.sendAt - now) / 1000) : 0;

  const save = () => {
    setEditing(false);
    if (d.kind === 'message') drafts.update(id, { ...d.fields, text });
    else if (d.kind === 'email') drafts.update(id, { ...d.fields, body: text });
    else if (d.kind === 'event') drafts.update(id, { ...d.fields, title: text });
  };
  const open = d.status === 'draft' || d.status === 'failed';
  const scheduled =
    d.scheduledAt && d.status === 'draft' ? sendsAtText(d.scheduledAt, new Date(now)) : '';
  const status =
    left > 0
      ? d.scheduledAt
        ? t('Scheduling in {n} s', { n: left })
        : d.kind === 'event'
          ? t('Adding in {n} s', { n: left })
          : d.kind === 'call'
            ? t('Calling in {n} s', { n: left })
            : t('Sending in {n} s', { n: left })
      : d.status === 'queued' && d.scheduledAt
        ? (d.note ?? '')
        : [t(STATUS[d.status]), d.note].filter(Boolean).join(': ');

  return (
    <View style={[styles.card, { borderColor: theme.border }]}>
      <AppText variant="bodyStrong" style={{ color: theme.text }}>
        {d.title}
      </AppText>
      {open && d.kind !== 'event' ? (
        // Who it really goes to: the number or address, not only the name said (approval-logic.ts).
        <AppText variant="bodySmall" style={{ color: theme.faint }}>
          {t('To: {recipients}', { recipients: requestForDraft(d).recipients.join(', ') })}
        </AppText>
      ) : null}
      {detail(d) ? (
        <AppText variant="bodySmall" style={{ color: theme.faint }}>
          {detail(d)}
        </AppText>
      ) : null}
      {d.kind === 'lens' ? (
        <Image
          source={{ uri: d.fields.photo }}
          style={styles.photo}
          resizeMode="cover"
          accessibilityLabel={t('The photo that would be sent to Google Lens')}
        />
      ) : null}
      {d.kind !== 'call' &&
        d.kind !== 'lens' &&
        (editing ? (
          <TextField
            value={text}
            onChangeText={setText}
            multiline
            autoFocus
            accessibilityLabel={t('Draft text')}
          />
        ) : (
          <AppText style={{ color: theme.text }}>{mainText(d)}</AppText>
        ))}
      {filesOf(d).length ? <Attachments items={filesOf(d)} theme={theme} /> : null}
      {open && fileCardNote(d) ? (
        <AppText variant="bodySmall" style={{ color: theme.text }}>
          {fileCardNote(d)!.note}
        </AppText>
      ) : null}
      {scheduled ? (
        <AppText variant="bodySmall" style={{ color: theme.faint }}>
          {scheduled}
        </AppText>
      ) : null}
      {status ? (
        <AppText variant="bodySmall" style={{ color: theme.faint }}>
          {status}
        </AppText>
      ) : null}
      {d.status === 'sent' && d.link && !isGone(d.link.open) ? (
        <View style={styles.row}>
          <Btn label={d.link.label} onPress={() => void openItem(d.link!.open)} theme={theme} />
        </View>
      ) : null}
      {d.status === 'queued' && d.scheduledAt ? (
        <View style={styles.row}>
          <Btn label={t('Cancel')} onPress={() => drafts.cancel(id)} theme={theme} />
        </View>
      ) : null}
      {open && (
        <View style={styles.row}>
          {editing ? (
            <Btn label={t('Done')} onPress={save} theme={theme} />
          ) : (
            <>
              <Btn
                label={d.kind === 'event' && d.fields.eventId ? t('Save') : t(ACTION[d.kind])}
                primary
                onPress={() => void runAction(id)}
                theme={theme}
              />
              {d.kind !== 'call' && d.kind !== 'lens' && (
                <Btn
                  label={t('Edit')}
                  onPress={() => {
                    holdDraft(id);
                    setEditing(true);
                  }}
                  theme={theme}
                />
              )}
              <Btn label={t('Cancel')} onPress={() => drafts.cancel(id)} theme={theme} />
            </>
          )}
        </View>
      )}
    </View>
  );
}

function Btn(p: { label: string; onPress: () => void; primary?: boolean; theme: Theme }) {
  return <Button title={p.label} onPress={p.onPress} variant={p.primary ? 'filled' : 'text'} />;
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: space.md,
    gap: space.xs,
    marginVertical: space.xs,
  },
  files: { gap: space.xs },
  file: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  thumb: { width: 64, height: 64, borderRadius: radius.md },
  photo: { width: '100%', height: 180, borderRadius: radius.md, marginVertical: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs },
});
