import { RESERVE_OPTIONS } from '@/engine/device-profile';
import { onIphone } from '@/engine/platform-text';
import { DEFAULTS } from '@/engine/settings';
import { ChipSection } from '@/features/settings/ChipSection';
import { Page } from '@/features/settings/Page';
import { pageText, st } from '@/features/settings/registry-text';
import { Button, ChoiceRow, NavRow, Row, Section } from '@/features/settings/ui';
// The speed test (/bench) is a development screen: it has no row here; the emulator and
// simulator checks open it by its deep link.
import { useSettings } from '@/features/settings/useSettings';

export default function AdvancedSettings() {
  const { s, rec, set } = useSettings();
  return (
    <Page title="Advanced">
      <Section title="Storage">
        <ChoiceRow
          {...st('storage_reserve')}
          options={RESERVE_OPTIONS.map((g) => ({ value: g, label: `${g} GB` }))}
          value={s.storageReserveGB}
          recommended={rec.storageReserveGB}
          format={(g) => `${g} GB`}
          onChange={(v) => set({ storageReserveGB: v })}
        />
        <NavRow {...pageText('storage')} href="/storage" />
      </Section>
      <Section title="Downloads">
        <ChoiceRow<'ask' | 'auto' | 'off'>
          {...st('mobile_data_downloads')}
          options={[
            { value: 'ask', label: 'Ask me' },
            { value: 'auto', label: 'Allow' },
            { value: 'off', label: 'Wi-Fi only' },
          ]}
          value={
            s.mobileDataDownloads === DEFAULTS.mobileDataDownloads ? null : s.mobileDataDownloads
          }
          recommended={DEFAULTS.mobileDataDownloads}
          onChange={(v) => set({ mobileDataDownloads: v ?? DEFAULTS.mobileDataDownloads })}
        />
        <Row {...st('quick_fixes')} value={s.quickFixes} onChange={(v) => set({ quickFixes: v })} />
      </Section>
      {/* iPhone: the model runs on the CPU only (ADR 0006), so there is no chip to choose. */}
      {onIphone() ? null : <ChipSection />}
      <Section title="Reset">
        <Button
          title="Use all Recommended values"
          onPress={() =>
            set({
              voiceChoice: DEFAULTS.voiceChoice,
              fps: null,
              frameWindow: null,
              imageDetail: null,
              videoKeepHours: null,
              audioKeepDays: null,
              storageReserveGB: null,
              modelUpdates: DEFAULTS.modelUpdates,
              mobileDataDownloads: DEFAULTS.mobileDataDownloads,
              quickFixes: DEFAULTS.quickFixes,
            })
          }
        />
      </Section>
    </Page>
  );
}
