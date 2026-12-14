import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { askToDeleteDownload, readInventory } from '@/engine/inventory';
import type { Inventory, Item } from '@/engine/inventory-logic';
import { formatBytes } from '@/engine/storage';
import { AppText, Button, ListRow, Section } from '@/ui';
import { t } from '@/i18n';

const size = (i: Item) => formatBytes(i.diskBytes ?? i.downloadBytes);

/**
 * Settings › Storage: what Sidekick has downloaded (size on the phone, version, delete where it
 * is safe) and what it could download (size, how it gets there). The same reading as the help
 * tool's answer about downloads (inventory.ts), so the two never disagree.
 */
export function DownloadsSection({ onChanged }: { onChanged?: () => void }) {
  const [inv, setInv] = useState<Inventory | null>(null);
  const load = useCallback(() => {
    void readInventory()
      .then(setInv)
      .catch(() => undefined);
  }, []);
  useEffect(load, [load]);
  if (!inv) return null;
  const have = inv.items.filter((i) => i.installed);
  const left = inv.items.filter((i) => !i.installed);
  const total = have.reduce((n, i) => n + (i.diskBytes ?? 0), 0);
  return (
    <>
      <Section title="Downloaded">
        <AppText variant="bodySmall" tone="muted">
          {have.length === 1
            ? t('1 download takes about {size} on this phone. {free} is free.', {
                size: formatBytes(total),
                free: formatBytes(inv.free),
              })
            : t('{n} downloads take about {size} on this phone. {free} is free.', {
                n: have.length,
                size: formatBytes(total),
                free: formatBytes(inv.free),
              })}
        </AppText>
        {have.map((i) => (
          <ListRow
            key={i.id}
            title={`${i.label} · ${size(i)}`}
            supporting={[
              i.does,
              i.version ? `version ${i.version}` : null,
              i.loaded ? 'in use now' : null,
              !i.deletable ? i.note : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            trailing={
              i.deletable ? (
                <Button
                  title="Delete"
                  variant="text"
                  onPress={() =>
                    askToDeleteDownload(i, () => {
                      load();
                      onChanged?.();
                    })
                  }
                />
              ) : undefined
            }
          />
        ))}
      </Section>
      {left.length ? (
        <Section title="Could be downloaded">
          {left.map((i) => (
            <View key={i.id}>
              <ListRow
                title={`${i.label} · ${formatBytes(i.downloadBytes)}`}
                supporting={[i.does, i.how, i.where].filter(Boolean).join(' · ')}
              />
            </View>
          ))}
        </Section>
      ) : null}
    </>
  );
}
