import { type ReactNode, useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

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
  TextField,
} from '@/ui';

import {
  askAboutSetting,
  helpEntry,
  helpHintDone,
  helpHintDue,
  type SettingHelpEntry,
} from './setting-help';

/**
 * Around a settings page: press and hold any row (or use its "What does this do?" accessibility
 * action) and a sheet explains it, with an "Ask Sidekick" field for a follow-up about that
 * setting; the answer shows in the sheet.
 */
export function SettingHelpHost({ children }: { children: ReactNode }) {
  const [entry, setEntry] = useState<SettingHelpEntry | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const open = useCallback((row: RowHelpRequest) => {
    helpHintDone();
    setQuestion('');
    setAnswer('');
    setEntry(helpEntry(row));
  }, []);
  const ask = async () => {
    const q = question.trim();
    if (!entry || !q || busy) return;
    setBusy(true);
    setAnswer('');
    try {
      setAnswer((await askAboutSetting(entry, q)) || 'I’m not sure.');
    } catch {
      setAnswer('I couldn’t answer just now. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };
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
              title={busy ? 'Thinking…' : 'Ask'}
              disabled={busy || !question.trim()}
              onPress={() => void ask()}
            />
          </ButtonRow>
        }
      >
        <View style={styles.body}>
          {entry?.desc ? <AppText>{entry.desc}</AppText> : null}
          {entry?.detail ? (
            <AppText variant="bodySmall" tone="muted">
              {entry.detail}
            </AppText>
          ) : null}
          <TextField
            label="Ask Sidekick about this setting"
            value={question}
            onChangeText={setQuestion}
            onSubmitEditing={() => void ask()}
            placeholder="For example: what happens if I turn it off?"
            returnKeyType="send"
          />
          {answer ? <AppText accessibilityLiveRegion="polite">{answer}</AppText> : null}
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
        Press and hold any setting to ask about it.
      </AppText>
      <IconButton
        name="close"
        size={18}
        accessibilityLabel="Close this tip"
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
    paddingLeft: space.md,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
}));

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: space.md, paddingBottom: space.sm },
});
