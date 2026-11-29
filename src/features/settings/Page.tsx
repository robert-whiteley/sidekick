import type { ReactNode } from 'react';

import { Page as UiPage } from '@/ui/Layout';

import { SettingHelpHost } from './SettingHelp';

/**
 * A settings / memory page: title in the header, scrolling themed content. Press and hold a row
 * to ask what it does (SettingHelp.tsx).
 */
export function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SettingHelpHost>
      <UiPage title={title}>{children}</UiPage>
    </SettingHelpHost>
  );
}
