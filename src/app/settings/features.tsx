import { useState } from 'react';

import { phoneFeatures, readDeviceProfile, speedTier } from '@/engine/device-profile';
import { Page } from '@/features/settings/Page';
import { Section } from '@/features/settings/ui';
import { AppText, Icon, ListRow, useColors } from '@/ui';
import { t } from '@/i18n';

export default function PhoneFeatures() {
  const c = useColors();
  const [p] = useState(() => readDeviceProfile());
  const features = phoneFeatures(p);
  return (
    <Page title="Phone features">
      <AppText variant="bodySmall" tone="muted">
        {t('{phone} · {speed} for AI', {
          phone: `${p.manufacturer} ${p.model}`.trim() || t('This phone'),
          speed: { high: t('fast'), mid: t('medium'), low: t('slower') }[speedTier(p)],
        })}
      </AppText>
      <Section title="On this phone">
        {features.map((f) => (
          <ListRow
            key={f.id}
            title={f.name}
            supporting={f.available ? t('Available') : (f.why ?? t('Not available on this phone'))}
            trailing={
              <Icon
                name={f.available ? 'check' : 'close'}
                size={20}
                color={f.available ? c.success : c.muted}
              />
            }
          />
        ))}
      </Section>
    </Page>
  );
}
