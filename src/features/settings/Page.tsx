import { HeaderHeightContext } from 'expo-router/react-navigation';
import { type ReactNode, useContext } from 'react';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';

import { useLanguage } from '@/i18n';
import { AskBar, dismissBarKeyboard } from '@/features/ask/AskBar';
import { Page as UiPage } from '@/ui/Layout';

import { SettingHelpHost } from './SettingHelp';

/**
 * A settings / memory / about page: title in the header, scrolling themed content, and the
 * docked Ask Sidekick bar (the main chat, AskBar.tsx) at the bottom. Press and hold a row to see
 * what it does and ask about it (SettingHelp.tsx).
 */
export function Page({
  title,
  children,
  bar = true,
  startAtEnd = false,
}: {
  title: string;
  children: ReactNode;
  /** The docked Ask Sidekick bar (false on pages that are a list of their own, like Tasks). */
  bar?: boolean;
  /** Opens scrolled to the bottom: a page read oldest first, like the chat. */
  startAtEnd?: boolean;
}) {
  // The page sits under the header: without its height the keyboard covered the bar's field
  // (phone, vc13).
  const header = useContext(HeaderHeightContext) ?? 0;
  useLanguage();
  return (
    <SettingHelpHost page={title}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={header}>
        <View style={styles.flex} onTouchStart={dismissBarKeyboard}>
          <UiPage title={title} startAtEnd={startAtEnd}>
            {children}
          </UiPage>
        </View>
        {bar ? <AskBar /> : null}
      </KeyboardAvoidingView>
    </SettingHelpHost>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
