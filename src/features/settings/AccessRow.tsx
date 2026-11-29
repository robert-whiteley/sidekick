import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';

import {
  type AccessId,
  accessSetting,
  type AccessState,
  accessState,
  requestAccess,
} from '@/engine/access';
import { Button, styles } from './ui';
import { AppText } from '@/ui';

const STATE: Record<AccessState, string> = {
  allowed: 'Allowed',
  ask: 'Not allowed yet',
  settings: 'Not allowed yet (allowed in the phone’s settings)',
  unavailable: 'Not on this phone',
};

/**
 * One permission an integration runs on (engine/access.ts): what it is for (from the settings
 * registry), whether it is allowed, and a button to allow it. Taking it back is done in the
 * phone's settings (apps can't remove their own permissions), which the second button opens.
 */
export function AccessRow({ id }: { id: AccessId }) {
  const d = accessSetting(id);
  const [state, setState] = useState<AccessState | null>(null);
  const refresh = useCallback(() => void accessState(id).then(setState), [id]);
  useEffect(() => {
    refresh();
    // Back from the phone's settings: show what was chosen there.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);
  if (!state || state === 'unavailable') return null;
  return (
    <View style={styles.item}>
      <AppText variant="bodyStrong">
        {d.name}: {STATE[state]}
      </AppText>
      <AppText variant="bodySmall" tone="muted">
        {d.desc.charAt(0).toUpperCase() + d.desc.slice(1)}. {String(d.consequence ?? '')}
      </AppText>
      {state === 'allowed' ? (
        <Button title="Take back in phone settings" onPress={() => void openAccessSettings(id)} />
      ) : (
        <Button title="Allow" onPress={() => void requestAccess(id).then(refresh, refresh)} />
      )}
    </View>
  );
}

/** Where the phone lets the user take a permission back. */
async function openAccessSettings(id: AccessId) {
  if (id === 'notifications') return void (await requestAccess(id));
  const { Linking } = await import('react-native');
  await Linking.openSettings().catch(() => {});
}
