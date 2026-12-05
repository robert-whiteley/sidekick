import { useLanguage } from '@/i18n';
import { Page } from '@/features/settings/Page';
import { pageText } from '@/features/settings/registry-text';
import { SettingHelpHint } from '@/features/settings/SettingHelp';
import { NavRow } from '@/features/settings/ui';

export default function SettingsScreen() {
  useLanguage();
  return (
    <Page title="Settings">
      <SettingHelpHint />
      <NavRow icon="chat" {...pageText('assistant')} href="/settings/assistant" />
      <NavRow icon="camera" {...pageText('camera')} href="/settings/camera" />
      <NavRow icon="link" {...pageText('connections')} href="/settings/connections" />
      <NavRow icon="search" {...pageText('phoneSearch')} href="/settings/phone-search" />
      <NavRow icon="lock" {...pageText('privacy')} href="/settings/privacy" />
      <NavRow icon="phone" {...pageText('features')} href="/settings/features" />
      <NavRow icon="history" {...pageText('memory')} href="/memory" />
      <NavRow icon="storage" {...pageText('storage')} href="/storage" />
      <NavRow icon="tune" {...pageText('advanced')} href="/settings/advanced" />
      <NavRow icon="info" {...pageText('about')} href="/about" />
    </Page>
  );
}
