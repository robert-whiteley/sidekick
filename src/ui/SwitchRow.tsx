import { View } from 'react-native';

import { ListRow } from './ListRow';
import { Toggle } from './Toggle';

/**
 * On/off setting: the whole row toggles (Android Settings pattern). The row and its switch both
 * carry the row's title as their label, so neither is announced (or flagged) as unnamed.
 */
export function SwitchRow(props: {
  title: string;
  supporting?: string | null;
  /** The full text for the press-and-hold help, when `supporting` shows only its first sentence. */
  help?: string | null;
  settingId?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <ListRow
      title={props.title}
      supporting={props.supporting}
      help={props.help}
      settingId={props.settingId}
      onPress={props.disabled ? undefined : () => props.onChange(!props.value)}
      accessibilityRole="switch"
      accessibilityLabel={props.title}
      accessibilityHint={props.supporting ?? undefined}
      accessibilityState={{ checked: props.value, disabled: props.disabled }}
      trailing={
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Toggle
            value={props.value}
            onChange={props.onChange}
            disabled={props.disabled}
            accessibilityLabel={props.title}
            accessibilityHint={props.supporting ?? undefined}
          />
        </View>
      }
    />
  );
}
