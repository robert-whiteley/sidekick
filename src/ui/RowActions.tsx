import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { t } from '@/i18n';

import { IconButton } from './IconButton';
import type { IconName } from './Icon';
import { ListRow } from './ListRow';
import { Sheet } from './Sheet';
import { TextButton } from './Button';

export type RowAction = {
  title: string;
  onPress: () => void;
  icon?: IconName;
  danger?: boolean;
  /** Not offered at all (a condition kept next to the action). */
  hidden?: boolean;
};

/**
 * What a row of a list or a card can do: the first action is one text button, every other action
 * is in an overflow menu (the "More" icon). Never a row of text buttons that wraps onto lines.
 * (`__tests__/ui-no-button-rows-test.ts` fails when a container holds three or more.)
 */
export function RowActions({ actions, title }: { actions: RowAction[]; title?: string }) {
  const [open, setOpen] = useState(false);
  const shown = actions.filter((a) => !a.hidden);
  if (shown.length === 0) return null;
  const [first, ...rest] = shown;
  return (
    <View style={styles.row}>
      <TextButton title={first.title} onPress={first.onPress} danger={first.danger} />
      {rest.length > 0 ? (
        <>
          <IconButton
            name="more"
            size={20}
            onPress={() => setOpen(true)}
            accessibilityLabel={t('More')}
          />
          <Sheet visible={open} title={title ?? t('More')} onClose={() => setOpen(false)}>
            {rest.map((a) => (
              <ListRow
                key={a.title}
                icon={a.icon}
                title={a.title}
                danger={a.danger}
                onPress={() => {
                  setOpen(false);
                  a.onPress();
                }}
              />
            ))}
          </Sheet>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center' } });
