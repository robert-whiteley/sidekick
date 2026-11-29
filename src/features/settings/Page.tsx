import type { ReactNode } from 'react';
import { KeyboardAvoidingView, StyleSheet } from 'react-native';

import { AskBar } from '@/features/ask/AskBar';
import { Page as UiPage } from '@/ui/Layout';

import { SettingHelpHost } from './SettingHelp';

/**
 * A settings / memory / about page: title in the header, scrolling themed content, and the
 * docked Ask Sidekick bar (the main chat, AskBar.tsx) at the bottom. Press and hold a row to see
 * what it does and ask about it (SettingHelp.tsx).
 */
export function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SettingHelpHost>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <UiPage title={title}>{children}</UiPage>
        <AskBar />
      </KeyboardAvoidingView>
    </SettingHelpHost>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
