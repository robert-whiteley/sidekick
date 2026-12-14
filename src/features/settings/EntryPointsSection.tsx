import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform } from 'react-native';

import SidekickNative from '../../../modules/sidekick-native';
import { iphoneNote, settingDesc } from './registry-text';
import { Button, Section } from './ui';
import { AppText } from '@/ui';
import { t } from '@/i18n';

/** The registry's words for the phone assistant (the same ones the assistant uses in chat). */
const ASSISTANT_DESC = settingDesc('phone_assistant');
const KEYBOARD_DESC = settingDesc('voice_typing_keyboard');

/** The registry's words for adding the iPhone widgets (iOS has no "add it for me"). */
const IPHONE_WIDGETS = iphoneNote('home_screen_widget');

/**
 * Android: phone assistant ("ask about my screen"), Quick Settings tile, widget. iPhone: how to
 * add the widgets and controls (targets/widgets); only the user can add them.
 */
export function EntryPointsSection() {
  const android =
    Platform.OS === 'android' && typeof SidekickNative.assistantIsDefault === 'function';
  const [isAssistant, setIsAssistant] = useState(false);
  const [keyboardOn, setKeyboardOn] = useState(false);
  const [note, setNote] = useState('');

  // Re-checked when coming back from the system settings page.
  useFocusEffect(
    useCallback(() => {
      if (!android) return;
      setIsAssistant(SidekickNative.assistantIsDefault());
      setKeyboardOn(SidekickNative.keyboardEnabled?.() ?? false);
    }, [android]),
  );

  if (Platform.OS === 'ios')
    return (
      <Section title="Quick ways to ask">
        <AppText variant="bodySmall" tone="muted">
          {IPHONE_WIDGETS}
        </AppText>
      </Section>
    );
  if (!android) return null;
  return (
    <Section title="Quick ways to ask">
      <AppText variant="bodySmall" tone="muted">
        {isAssistant ? t('Sidekick is your phone’s assistant.') : ASSISTANT_DESC}
      </AppText>
      <Button
        title={isAssistant ? 'Phone assistant settings' : 'Make Sidekick the phone’s assistant'}
        onPress={() => {
          if (!SidekickNative.openAssistantSettings()) setNote(t('Couldn’t open settings.'));
        }}
      />
      <Button
        title="Add Quick Settings tile"
        onPress={() =>
          setNote(
            SidekickNative.requestAddTile()
              ? ''
              : t('Pull down Quick Settings, tap the pencil and drag “Ask Sidekick” in.'),
          )
        }
      />
      <Button
        title="Add home-screen widget"
        onPress={() =>
          setNote(
            SidekickNative.requestAddWidget()
              ? ''
              : t('Long-press the home screen, tap Widgets and pick Sidekick.'),
          )
        }
      />
      {SidekickNative.openKeyboardSettings ? (
        <>
          <AppText variant="bodySmall" tone="muted">
            {`${KEYBOARD_DESC} ${keyboardOn ? t('It is switched on.') : t('Switch on “Sidekick voice typing” in the list that opens.')}`}
          </AppText>
          <Button
            title={keyboardOn ? 'Keyboard settings' : 'Turn on voice typing keyboard'}
            onPress={() => {
              if (!SidekickNative.openKeyboardSettings?.()) setNote(t('Couldn’t open settings.'));
            }}
          />
        </>
      ) : null}
      {note ? (
        <AppText variant="bodySmall" tone="muted">
          {note}
        </AppText>
      ) : null}
    </Section>
  );
}
