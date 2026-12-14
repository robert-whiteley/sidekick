import { type ReactNode, useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { chatBridge } from '@/features/ask/chat-bridge';
import {
  AppText,
  Button,
  ButtonRow,
  IconButton,
  makeStyles,
  radius,
  RowHelpContext,
  type RowHelpRequest,
  Sheet,
  space,
  TextButton,
} from '@/ui';

import { helpEntry, helpHintDone, helpHintDue, type SettingHelpEntry } from './setting-help';
import { t } from '@/i18n';

/**
 * Around a settings page: press and hold any row (or use its "What does this do?" accessibility
 * action) and a sheet shows its one-line description, More for the longer text, and "Ask about
 * this": the question goes into the main chat with the setting as its subject, and the docked
 * Ask Sidekick bar shows the answer on this page.
 */
export function SettingHelpHost({ children, page }: { children: ReactNode; page?: string }) {
  const [entry, setEntry] = useState<SettingHelpEntry | null>(null);
  const [more, setMore] = useState(false);
  const open = useCallback((row: RowHelpRequest) => {
    helpHintDone();
    setMore(false);
    setEntry(helpEntry(row));
  }, []);
  return (
    <RowHelpContext.Provider value={open}>
      {children}
      <Sheet
        visible={entry !== null}
        title={entry?.title ?? ''}
        onClose={() => setEntry(null)}
        footer={
          <ButtonRow>
            <Button variant="text" title="Close" onPress={() => setEntry(null)} />
            <Button
              variant="filled"
              title="Ask about this"
              onPress={() => {
                if (entry)
                  chatBridge.askAbout(
                    entry.title,
                    entry.id,
                    page,
                    [entry.desc, entry.detail].filter(Boolean).join(' '),
                  );
                setEntry(null);
              }}
            />
          </ButtonRow>
        }
      >
        <View style={styles.body}>
          {entry?.desc ? <AppText>{entry.desc}</AppText> : null}
          {entry?.detail && more ? (
            <AppText variant="bodySmall" tone="muted">
              {entry.detail}
            </AppText>
          ) : null}
          {entry?.detail && !more ? (
            <TextButton title="More" onPress={() => setMore(true)} />
          ) : null}
        </View>
      </Sheet>
    </RowHelpContext.Provider>
  );
}

/** On the Settings list until the help was used or the bar closed. */
export function SettingHelpHint() {
  const st = useStyles();
  const [show, setShow] = useState(helpHintDue);
  if (!show) return null;
  return (
    <View style={st.hint}>
      <AppText variant="bodySmall" style={styles.flex}>
        {t('Press and hold any setting to ask about it.')}
      </AppText>
      <IconButton
        name="close"
        size={18}
        accessibilityLabel={t('Close this tip')}
        onPress={() => {
          helpHintDone();
          setShow(false);
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  hint: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingStart: space.md,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
}));

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: space.sm, paddingBottom: space.sm, alignItems: 'flex-start' },
});
