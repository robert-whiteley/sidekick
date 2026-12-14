import { Stack } from 'expo-router';

import { t } from '@/i18n';
import { StorageScreen } from '@/features/storage/StorageScreen';

export default function Storage() {
  return (
    <>
      <Stack.Screen options={{ title: t('Storage') }} />
      <StorageScreen />
    </>
  );
}
