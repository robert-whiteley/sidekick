import { type Href, router } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { type ApprovalRequest } from '@/engine/approval-logic';
import { actionable, dismissLabel, type Notice, notices } from '@/engine/notices';
import { openItem } from '@/integrations/open-item';
import { MediaMoment } from './MediaMoment';
import type { ChatTheme } from './theme';
import { AppText, Button, radius, space, Tappable } from '@/ui';

/** Keeps the shared notice list (src/engine/notices.ts) in React state. */
export function useNotices(): Notice[] {
  return useSyncExternalStore(
    (onChange) => notices.subscribe(onChange),
    () => notices.all,
  );
}

/**
 * One notice in the chat. 'info': a faint small line; tap opens the setting it is about.
 * 'decision': a card with its buttons.
 */
export function NoticeItem({ n, theme }: { n: Notice; theme: ChatTheme }) {
  if (n.kind === 'info' && n.actions?.length) {
    // A done action's status chip ("Online lookup off · Undo"): small, goes by itself (fadeMs).
    return (
      <View style={styles.chip} accessibilityRole="alert">
        <AppText variant="caption" style={{ color: theme.faint }}>
          {n.text}
        </AppText>
        {n.actions.map((a) => (
          <Tappable
            key={a.id}
            target
            feedback="dim"
            onPress={() => notices.act(n.key, a.id)}
            accessibilityRole="button"
            accessibilityLabel={a.label}
          >
            <AppText variant="caption" tone="primary">
              {a.label}
            </AppText>
          </Tappable>
        ))}
      </View>
    );
  }
  if (n.kind === 'info') {
    return (
      <Tappable
        target={!!(n.href || n.open)}
        feedback="dim"
        onPress={() => {
          if (n.open) void openItem(n.open);
          else if (n.href) router.push(n.href as Href);
        }}
        disabled={!n.href && !n.open}
        accessibilityRole={n.href || n.open ? 'link' : 'text'}
        style={styles.info}
      >
        <AppText variant="caption" style={[styles.infoText, { color: theme.faint }]}>
          {n.text}
        </AppText>
      </Tappable>
    );
  }
  if (n.approval) return <ToolApprovalCard n={n} req={n.approval} theme={theme} />;
  if (n.armAt !== undefined || n.expiresAt !== undefined)
    return <ApprovalCard n={n} theme={theme} />;
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <AppText variant="bodySmall" style={{ color: theme.text }}>
        {n.text}
      </AppText>
      {n.media ? <MediaMoment media={n.media} /> : null}
      <View style={styles.actions}>
        {(n.actions ?? []).map((a) => (
          <Button
            key={a.id}
            variant="outlined"
            title={a.label}
            onPress={() => notices.act(n.key, a.id)}
          />
        ))}
        <Button
          variant="text"
          title={dismissLabel(n) === 'Cancel' ? t('Cancel') : t('Not now')}
          onPress={() => notices.decline(n.key)}
        />
      </View>
    </View>
  );
}

/**
 * A tool call waiting for the user's tap (approvals.ts): the app it reaches, who it goes to, the
 * exact words, and a thumbnail of every attachment. Only these buttons decide it; for a send or
 * a delete they work after a short delay, and "this request" is not offered.
 */
function ToolApprovalCard({
  n,
  req,
  theme,
}: {
  n: Notice;
  req: ApprovalRequest;
  theme: ChatTheme;
}) {
  const [ready, setReady] = useState(() => actionable(n, Date.now()));
  useEffect(() => {
    const wait = (n.armAt ?? 0) - Date.now();
    if (wait <= 0) return;
    const t = setTimeout(() => setReady(actionable(n, Date.now())), wait + 20);
    return () => clearTimeout(t);
  }, [n]);
  const actions = n.actions ?? [];
  return (
    <View
      accessibilityRole="alert"
      style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
    >
      <AppText variant="bodyStrong" style={{ color: theme.text }}>
        {t('{action} in {app}', { action: req.action, app: req.app })}
      </AppText>
      {req.recipients.length ? (
        <AppText variant="bodySmall" style={{ color: theme.text }}>
          {t('To: {recipients}', { recipients: req.recipients.join(', ') })}
        </AppText>
      ) : null}
      {req.content ? (
        <AppText variant="bodySmall" style={{ color: theme.text }}>
          {req.content}
        </AppText>
      ) : null}
      {req.attachments.length ? (
        <ScrollView horizontal contentContainerStyle={styles.thumbs}>
          {req.attachments.map((a) =>
            a.kind === 'image' ? (
              <Image
                key={a.uri}
                source={{ uri: a.uri }}
                accessibilityLabel={a.name}
                style={styles.thumb}
              />
            ) : (
              <View
                key={a.uri}
                style={[styles.thumb, styles.fileThumb, { borderColor: theme.border }]}
              >
                <AppText variant="caption" numberOfLines={3} style={{ color: theme.faint }}>
                  {a.name}
                </AppText>
              </View>
            ),
          )}
        </ScrollView>
      ) : null}
      <View style={styles.actions}>
        {(n.draft ? [] : actions).map((a, i) => (
          <Button
            key={a.id}
            variant={i === 0 ? 'filled' : a.id === 'deny' ? 'text' : 'outlined'}
            title={a.id === 'always' ? t('Always allow for this') : a.label}
            disabled={a.id !== 'deny' && !ready}
            accessibilityLabel={
              a.id !== 'deny' && !ready
                ? t('{label}, available in a moment', { label: a.label })
                : a.label
            }
            onPress={() => notices.act(n.key, a.id)}
          />
        ))}
      </View>
    </View>
  );
}

/**
 * A critical settings change waiting for a tap (settings-registry.ts). The Approve button sits at
 * the card's top right, away from the send button and the reply's own buttons below it, works
 * only after a short delay, and the card goes away by itself when not used.
 */
function ApprovalCard({ n, theme }: { n: Notice; theme: ChatTheme }) {
  const [ready, setReady] = useState(() => actionable(n, Date.now()));
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const wait = (n.armAt ?? 0) - Date.now();
    if (wait > 0) timers.push(setTimeout(() => setReady(actionable(n, Date.now())), wait + 20));
    if (n.expiresAt !== undefined)
      timers.push(setTimeout(() => notices.expire(), Math.max(0, n.expiresAt - Date.now())));
    return () => timers.forEach(clearTimeout);
  }, [n]);
  const approve = n.actions?.[0];
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.top}>
        <AppText variant="bodySmall" style={[styles.flex, { color: theme.text }]}>
          {n.text}
        </AppText>
        {approve ? (
          <Button
            variant="filled"
            title={approve.label}
            disabled={!ready}
            accessibilityLabel={
              ready ? approve.label : t('{label}, available in a moment', { label: approve.label })
            }
            onPress={() => notices.act(n.key, approve.id)}
          />
        ) : null}
      </View>
      <View style={styles.actions}>
        {/* The choices after the first (Online lookup: "Always allow online"). */}
        {(n.actions ?? []).slice(1).map((a) => (
          <Button
            key={a.id}
            variant="outlined"
            title={a.label}
            disabled={!ready}
            accessibilityLabel={
              ready ? a.label : t('{label}, available in a moment', { label: a.label })
            }
            onPress={() => notices.act(n.key, a.id)}
          />
        ))}
        <Button
          variant="text"
          title={dismissLabel(n) === 'Cancel' ? t('Cancel') : t('Not now')}
          onPress={() => notices.decline(n.key)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  flex: { flex: 1 },
  info: { alignSelf: 'center', paddingVertical: space.xxs },
  chip: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.xs,
  },
  infoText: { textAlign: 'center' },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  thumbs: { gap: space.sm },
  thumb: { width: 72, height: 72, borderRadius: radius.md },
  fileThumb: { borderWidth: 1, padding: space.xs, justifyContent: 'center' },
});
