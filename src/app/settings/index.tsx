import { platformText } from '@/engine/platform-text';
import { Page } from '@/features/settings/Page';
import { SettingHelpHint } from '@/features/settings/SettingHelp';
import { NavRow } from '@/features/settings/ui';

export default function SettingsScreen() {
  return (
    <Page title="Settings">
      <SettingHelpHint />
      <NavRow
        icon="chat"
        label="Assistant"
        hint={platformText('settingsAssistantHint')}
        href="/settings/assistant"
      />
      <NavRow
        icon="camera"
        label="Camera & audio"
        hint={platformText('settingsCameraHint')}
        href="/settings/camera"
      />
      <NavRow
        icon="link"
        label="Connections"
        hint={platformText('settingsConnectionsHint')}
        href="/settings/connections"
      />
      <NavRow
        icon="search"
        label="Phone search"
        hint="Photos, folders and files Sidekick may search"
        href="/settings/phone-search"
      />
      <NavRow
        icon="lock"
        label="Privacy"
        hint={platformText('settingsPrivacyHint')}
        href="/settings/privacy"
      />
      <NavRow
        icon="phone"
        label="Phone features"
        hint="What this phone can and can't do"
        href="/settings/features"
      />
      <NavRow
        icon="tune"
        label="Advanced"
        hint={platformText('settingsAdvancedHint')}
        href="/settings/advanced"
      />
      <NavRow
        icon="history"
        label="Memory"
        hint="You, people, to-dos, timeline, saved"
        href="/memory"
      />
      <NavRow
        icon="storage"
        label="Storage"
        hint="What's using space, how long things are kept"
        href="/storage"
      />
      <NavRow
        icon="info"
        label="About Sidekick"
        hint="Version, what's new, privacy policy, licences, feedback"
        href="/about"
      />
    </Page>
  );
}
