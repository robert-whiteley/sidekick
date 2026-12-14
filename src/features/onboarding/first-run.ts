/**
 * First run with zero taps (docs/PLAN-v2.md "First run"): check space, start the download by
 * itself on Wi-Fi, ask only before using mobile data, then an intro message in the chat and a
 * silent speed check. Pure decisions here (tested); FirstRun.tsx shows them.
 */

import { platformText } from '@/engine/platform-text';
import { tx } from '@/i18n';

export type MobilePref = 'ask' | 'auto' | 'off';

export type FirstRunStep =
  /** Not enough free space: show what's needed and a link to the phone's storage settings. */
  | { step: 'short-space'; shortBy: number }
  /** Downloading (or queued for Wi-Fi when [wifiOnly]); nothing to ask. */
  | { step: 'download'; wifiOnly: boolean }
  /** On mobile data: ask "now on mobile data, or wait for Wi-Fi?" while queued for Wi-Fi. */
  | { step: 'ask-mobile'; wifiOnly: true };

export function firstRunStep(o: {
  neededBytes: number;
  freeBytes: number;
  reserveBytes: number;
  wifi: boolean;
  mobilePref: MobilePref;
  /** The user said "Download now" on the mobile-data card. */
  mobileAllowed: boolean;
}): FirstRunStep {
  const shortBy = o.neededBytes + o.reserveBytes - o.freeBytes;
  if (shortBy > 0) return { step: 'short-space', shortBy };
  if (o.wifi) return { step: 'download', wifiOnly: !o.mobileAllowed && o.mobilePref !== 'auto' };
  if (o.mobileAllowed || o.mobilePref === 'auto') return { step: 'download', wifiOnly: false };
  if (o.mobilePref === 'off') return { step: 'download', wifiOnly: true };
  return { step: 'ask-mobile', wifiOnly: true };
}

export type IntroMessage = { text: string };

/** The first message in the chat once Sidekick is ready: words only, no suggestion chips. */
export function introMessage(): IntroMessage {
  return {
    text: platformText('introText'),
  };
}

/** The explainer shown while the download runs, in plain words. */
export const EXPLAINER: { title: string; body: string }[] = [
  {
    title: tx('What Sidekick does'),
    body: platformText('explainerWhat'),
  },
  {
    title: tx('Your data stays on your phone'),
    body: tx('No account, no cloud. Nothing you say, show or type is sent to anyone.'),
  },
  {
    title: tx('Works offline'),
    body: tx(
      'Everything works with no internet, even in airplane mode. Only web search goes online, and only if you turn it on.',
    ),
  },
  {
    title: tx("What it's good at"),
    body: platformText('explainerGoodAt'),
  },
  {
    title: tx('Its limits'),
    body: tx(
      "It's a small AI that runs on your phone, so it isn't an expert on deep specifics and can get things wrong. Check anything important.",
    ),
  },
];
