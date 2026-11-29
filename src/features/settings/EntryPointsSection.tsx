import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform } from 'react-native';

import SidekickNative from '../../../modules/sidekick-native';
import { settingDesc } from './registry-text';
import { Button, Section } from './ui';
import { AppText } from '@/ui';

/** The registry's words for the phone assistant (the same ones the assistant uses in chat). */
const ASSISTANT_DESC = settingDesc('phone_assistant');

/** Android only: phone assistant ("ask about my screen"), Quick Settings tile, widget. */
export function EntryPointsSection() {
  const android =
    Platform.OS === 'android' && typeof SidekickNative.assistantIsDefault === 'function';
  const [isAssistant, setIsAssistant] = useState(false);
  const [note, setNote] = useState('');

  // Re-checked when coming back from the system settings page.
  useFocusEffect(
    useCallback(() => {
      if (android) setIsAssistant(SidekickNative.assistantIsDefault());
    }, [android]),
  );

  if (!android) return null;
  return (
    <Section title="Quick ways to ask">
      <AppText variant="bodySmall" tone="muted">
        {isAssistant ? 'Sidekick is your phone’s assistant.' : ASSISTANT_DESC}
      </AppText>
      <Button
        title={isAssistant ? 'Phone assistant settings' : 'Make Sidekick the phone’s assistant'}
        onPress={() => {
          if (!SidekickNative.openAssistantSettings()) setNote("Couldn't open settings.");
        }}
      />
      <Button
        title="Add Quick Settings tile"
        onPress={() =>
          setNote(
            SidekickNative.requestAddTile()
              ? ''
              : 'Pull down Quick Settings, tap the pencil and drag "Ask Sidekick" in.',
          )
        }
      />
      <Button
        title="Add home-screen widget"
        onPress={() =>
          setNote(
            SidekickNative.requestAddWidget()
              ? ''
              : 'Long-press the home screen, tap Widgets and pick Sidekick.',
          )
        }
      />
      {note ? (
        <AppText variant="bodySmall" tone="muted">
          {note}
        </AppText>
      ) : null}
    </Section>
  );
}
