import { useLanguage } from '@/i18n';
import { Page } from '@/features/settings/Page';
import { pageText } from '@/features/settings/registry-text';
import { SettingHelpHint } from '@/features/settings/SettingHelp';
import { NavRow } from '@/features/settings/ui';
import { screenServiceBuilt } from '@/engine/screen-service';

export default function SettingsScreen() {
  useLanguage();
  return (
    <Page title="Settings">
      <SettingHelpHint />
      <NavRow icon="chat" {...pageText('assistant')} href="/settings/assistant" />
      <NavRow icon="camera" {...pageText('camera')} href="/settings/camera" />
      <NavRow icon="link" {...pageText('connections')} href="/settings/connections" />
      <NavRow icon="search" {...pageText('phoneSearch')} href="/settings/phone-search" />
      {screenServiceBuilt() ? (
        <NavRow
          icon="readAloud"
          label="Read the screen text"
          hint="Ask about, summarise or translate what is on your screen, from the tile, widget or voice"
          href="/settings/screen"
        />
      ) : null}
      <NavRow icon="lock" {...pageText('privacy')} href="/settings/privacy" />
      <NavRow icon="phone" {...pageText('features')} href="/settings/features" />
      <NavRow icon="storage" {...pageText('storage')} href="/storage" />
      <NavRow icon="tune" {...pageText('advanced')} href="/settings/advanced" />
      <NavRow icon="info" {...pageText('about')} href="/about" />
    </Page>
  );
}
