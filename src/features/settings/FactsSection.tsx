import { View } from 'react-native';

import { approveFact, deleteFact, savedFacts } from '@/memory/store';
import { confirm, Section, styles } from './ui';
import { AppText, TextButton } from '@/ui';
import { t } from '@/i18n';

export type Fact = Awaited<ReturnType<typeof savedFacts>>[number];

export function FactsSection({ facts, onChanged }: { facts: Fact[]; onChanged: () => void }) {
  const approve = async (f: Fact) => {
    await approveFact(f.id);
    onChanged();
  };
  const remove = async (f: Fact) => {
    await deleteFact(f.id);
    onChanged();
  };
  // Deleting a saved fact asks first, saying which one, like every other delete in the app.
  const askRemove = (f: Fact) =>
    confirm('Delete 1 fact?', `“${f.text}” will be forgotten. This can’t be undone.`, () =>
      remove(f),
    );
  const suggested = facts.filter((f) => f.status === 'suggested');
  const saved = facts.filter((f) => f.status === 'saved');
  return (
    <Section title="About you">
      <AppText variant="bodySmall" tone="muted">
        {t('Say “remember that…” to save a fact.')}
      </AppText>
      {suggested.length > 0 && (
        <AppText>{t('Suggested from what you said (only used once you approve)')}</AppText>
      )}
      {suggested.map((f) => (
        <View key={f.id} style={[styles.item, styles.itemRow]}>
          <AppText style={styles.rowText}>{f.text}</AppText>
          <TextButton title="Approve" onPress={() => void approve(f)} />
          <TextButton title="Reject" onPress={() => void remove(f)} danger />
        </View>
      ))}
      {saved.length === 0 && suggested.length === 0 && (
        <AppText variant="bodySmall" tone="muted">
          {t('No facts saved yet.')}
        </AppText>
      )}
      {saved.map((f) => (
        <View key={f.id} style={[styles.item, styles.itemRow]}>
          <AppText style={styles.rowText}>{f.text}</AppText>
          <TextButton title="Delete" onPress={() => askRemove(f)} danger />
        </View>
      ))}
    </Section>
  );
}
