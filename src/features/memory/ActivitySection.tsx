import { useFocusEffect, router } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { type ActivityRow, rowDetail, rowTitle } from '@/engine/activity-logic';
import { errorLabel } from '@/engine/log';
import { Button, confirm, formatTime, Section, styles } from '@/features/settings/ui';
import { hrefOf, openItem } from '@/integrations/open-item';
import { deleteActivityRow, searchActivity } from '@/memory/activity';
import { AppText, Tappable, TextButton } from '@/ui';
import { t } from '@/i18n';

const PAGE = 50;

/**
 * What Sidekick did for you, newest first: events, messages, alarms, contacts, settings,
 * permissions, routines. A row opens its item in its own app where that is possible.
 */
export function ActivitySection() {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(PAGE);

  const reload = useCallback(async () => {
    try {
      const r = await searchActivity({ limit });
      setRows(r.rows);
      setTotal(r.total);
    } catch (e) {
      console.log(`[memory] activity unavailable: ${errorLabel(e)}`);
    }
  }, [limit]);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const open = (target: string) => {
    const href = hrefOf(target);
    if (href) router.push(href as never);
    else void openItem(target);
  };

  return (
    <Section title="What Sidekick did">
      <AppText variant="bodySmall" tone="muted">
        {t(
          'Everything Sidekick did for you, newest first. Nothing is kept here while you are off the record.',
        )}
      </AppText>
      {rows.length === 0 && (
        <AppText variant="bodySmall" tone="muted">
          {t('Nothing yet. Ask Sidekick to add an event or set an alarm and it shows here.')}
        </AppText>
      )}
      {rows.map((x) => (
        <View key={x.id} style={styles.item}>
          <View style={styles.itemRow}>
            <AppText variant="bodySmall" tone="muted" style={styles.flex}>
              {formatTime(x.at)}
            </AppText>
            <TextButton
              title="Delete"
              onPress={() =>
                confirm('Delete this row?', 'It is forgotten. This can’t be undone.', async () => {
                  await deleteActivityRow(x.id);
                  void reload();
                })
              }
              accessibilityLabel="Delete this row"
              danger
            />
          </View>
          <Tappable
            feedback="dim"
            disabled={!x.open}
            onPress={() => x.open && open(x.open)}
            accessibilityRole={x.open ? 'link' : 'text'}
            accessibilityHint={x.open ? t('Opens it in its app') : undefined}
          >
            <AppText variant="bodyStrong">{rowTitle(x)}</AppText>
            <AppText variant="bodySmall" tone="muted" numberOfLines={3}>
              {rowDetail(x)}
            </AppText>
            {x.open ? (
              <AppText variant="bodySmall" tone="primary">
                {t('Open')}
              </AppText>
            ) : null}
          </Tappable>
        </View>
      ))}
      {total > rows.length && (
        <Button title="Show more" onPress={() => setLimit((l) => l + PAGE)} />
      )}
    </Section>
  );
}
