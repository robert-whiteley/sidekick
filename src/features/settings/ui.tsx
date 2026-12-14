import type { Href } from 'expo-router';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import {
  Button as UiButton,
  firstSentence,
  type IconName,
  ListRow,
  showDialog,
  space,
  SwitchRow,
  TOUCH,
} from '@/ui';

export { ChoiceRow, Section } from '@/ui';

/** On/off setting (kept name: Row). */
export function Row(props: {
  label: string;
  hint?: string;
  settingId?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <SwitchRow
      title={props.label}
      // One short sentence on the page; the rest is in the press-and-hold sheet.
      supporting={firstSentence(props.hint)}
      help={props.hint}
      settingId={props.settingId}
      value={props.value}
      onChange={props.onChange}
      disabled={props.disabled}
    />
  );
}

/** A page-level action (tonal button, left-aligned). */
export function Button(props: {
  title: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <UiButton
      title={props.title}
      onPress={props.onPress}
      danger={props.danger}
      disabled={props.disabled}
      variant={props.danger ? 'outlined' : 'tonal'}
      style={styles.pageButton}
    />
  );
}

/** A row that opens another page (settings section, integration, Memory…). */
export function NavRow(props: {
  label: string;
  hint?: string;
  /** Given by the registry's text for a setting that has its own page; not used by the row. */
  settingId?: string;
  href: Href;
  icon?: IconName;
}) {
  return (
    <ListRow
      title={props.label}
      supporting={props.hint}
      icon={props.icon}
      navigates
      onPress={() => router.push(props.href)}
    />
  );
}

/** Asks before doing something that can't be undone. */
export function confirm(title: string, message: string, action: () => void | Promise<void>) {
  showDialog(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => void action() },
  ]);
}

export function formatTime(at: number): string {
  return new Date(at).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Colour-free layout helpers shared by the settings and memory pages. */
export const styles = StyleSheet.create({
  pageButton: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  // The text of a row of text and buttons: wraps the buttons under it when the text would be squeezed (large text, small screens).
  rowText: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 200 },
  tapRow: { minHeight: TOUCH, justifyContent: 'center' },
  item: { paddingVertical: space.sm, gap: space.xs },
  group: { gap: space.xs, marginTop: space.md },
  itemRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
});
