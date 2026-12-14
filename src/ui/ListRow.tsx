import { type ReactNode, useContext } from 'react';
import { StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { Icon, type IconName } from './Icon';
import { RowHelpContext } from './RowHelp';
import { Tappable } from './Tappable';
import { AppText } from './Text';
import { useColors } from './theme';
import { space, TOUCH } from './tokens';

/**
 * A Material list item: title, optional supporting text, optional trailing control. Tappable when
 * onPress is given (with a chevron when it opens another page).
 */
export function ListRow(props: {
  title: string;
  supporting?: string | null;
  /** A leading icon (a settings section): what the row is about, at a glance. */
  icon?: IconName;
  /** Everything the row can say about itself, for the press-and-hold help (RowHelpContext). */
  help?: string | null;
  /** The row is this setting of the settings registry (the help sheet reads its words there). */
  settingId?: string;
  onPress?: () => void;
  /** Opens another page: shows a chevron and announces as a link. */
  navigates?: boolean;
  trailing?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  accessibilityRole?: 'button' | 'link' | 'switch' | 'radio';
  accessibilityState?: { checked?: boolean; disabled?: boolean; selected?: boolean };
  /** Read instead of the row's words (a switch row: its title, with the rest as the hint). */
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const c = useColors();
  const body = (
    <>
      {props.icon ? <Icon name={props.icon} size={24} color={c.icon} /> : null}
      <View style={styles.text}>
        <AppText variant="body" tone={props.danger ? 'danger' : 'default'}>
          {t(props.title)}
        </AppText>
        {props.supporting ? (
          <AppText variant="bodySmall" tone="muted">
            {t(props.supporting)}
          </AppText>
        ) : null}
      </View>
      {props.trailing}
      {props.navigates ? <Icon name="chevron" size={20} color={c.muted} /> : null}
    </>
  );
  const askHelp = useContext(RowHelpContext);
  // A row that opens a page has the same help (a long press on Storage just opened it, vc13).
  const help = askHelp
    ? () =>
        askHelp({
          title: props.title,
          text: props.help ?? props.supporting,
          id: props.settingId,
        })
    : undefined;
  if (!props.onPress && !help) return <View style={styles.row}>{body}</View>;
  return (
    <Tappable
      onPress={props.onPress}
      onLongPress={help}
      disabled={props.disabled}
      hitSlop={0}
      style={[styles.row, props.disabled && styles.disabled]}
      accessibilityRole={
        props.accessibilityRole ?? (props.navigates ? 'link' : props.onPress ? 'button' : undefined)
      }
      accessibilityState={props.accessibilityState}
      accessibilityLabel={props.accessibilityLabel}
      accessibilityHint={props.accessibilityHint}
      // The same help without a long press: a screen reader's actions menu.
      accessibilityActions={help ? [{ name: 'help', label: 'What does this do?' }] : undefined}
      onAccessibilityAction={
        help ? (e) => e.nativeEvent.actionName === 'help' && help() : undefined
      }
    >
      {body}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: TOUCH + space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.sm,
  },
  text: { flex: 1, gap: space.xxs },
  disabled: { opacity: 0.38 },
});
