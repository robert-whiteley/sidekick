import * as Clipboard from 'expo-clipboard';
import { Linking, Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import {
  type CodeButton,
  type CodeContent,
  copyText,
  describeCode,
  parseCode,
  type ScannedCode,
} from './codes-logic';
import { launchOutcome } from './launch-logic';
import { notices } from './notices';

/**
 * QR codes and barcodes: read on the phone (ZXing, native) from a photo or the latest camera
 * frame; the result goes in the chat as a card. Nothing is opened, joined or saved without a tap.
 */

/** The codes in a JPEG; empty when none, or on phones without the scanner. */
export async function scanCodes(path: string): Promise<CodeContent[]> {
  if (Platform.OS === 'web' || !SidekickNative.scanCodes) return [];
  try {
    const list = JSON.parse(
      await SidekickNative.scanCodes(path.replace(/^file:\/\//, '')),
    ) as ScannedCode[];
    return list.map(parseCode);
  } catch {
    return [];
  }
}

const LABELS: Record<CodeButton, string> = {
  open: 'Open link',
  wifi: 'Join Wi-Fi',
  contact: 'Add contact',
  call: 'Call',
  email: 'Email',
  copy: 'Copy',
};

/** Shows a card for each code with its buttons (Open link etc. only run on tap). */
export function postCodeCards(codes: CodeContent[], now = Date.now()) {
  codes.slice(0, 3).forEach((c, i) => {
    const { text, buttons } = describeCode(c);
    notices.post(
      {
        key: `code:${now}:${i}`,
        kind: 'decision',
        text,
        actions: buttons.map((b) => ({ id: b, label: LABELS[b] })),
      },
      (id) => void runCodeAction(c, id as CodeButton),
    );
  });
}

/** A tap that did nothing says so (the card stays). */
function couldNot(what: string) {
  notices.post({ key: `code:failed:${Date.now()}`, kind: 'info', text: `I couldn't ${what}.` });
}

const open = (url: string, what: string) => Linking.openURL(url).catch(() => couldNot(what));

export async function runCodeAction(c: CodeContent, b: CodeButton): Promise<void> {
  switch (b) {
    case 'open':
      if (c.kind === 'url') await open(c.url, 'open the link');
      return;
    case 'copy':
      await Clipboard.setStringAsync(copyText(c));
      return;
    case 'call':
      if (c.kind === 'phone')
        await open(`tel:${c.number.replace(/[^\d+]/g, '')}`, 'start the call');
      return;
    case 'email':
      if (c.kind === 'email')
        await open(
          `mailto:${c.to}${c.subject ? `?subject=${encodeURIComponent(c.subject)}` : ''}`,
          'open your email app',
        );
      return;
    case 'wifi': {
      if (c.kind !== 'wifi') return;
      const sec = c.security === 'nopass' ? 'OPEN' : c.security === 'SAE' ? 'WPA3' : c.security;
      const shown = SidekickNative.wifiAddNetwork?.(c.ssid, c.password, sec) ?? false;
      if (!shown) {
        // Older Android: copy the password and open Wi-Fi settings to pick the network there.
        if (c.password) await Clipboard.setStringAsync(c.password);
        const opened = await Linking.sendIntent('android.settings.WIFI_SETTINGS').then(
          () => true,
          () => false,
        );
        notices.post({
          key: 'code:wifi-help',
          kind: 'info',
          text: `${opened ? 'Pick' : "Open your phone's Wi-Fi settings and pick"} "${c.ssid}"${opened ? ' in Wi-Fi settings' : ''}${c.password ? ' and paste the password (copied)' : ''}.`,
        });
      }
      return;
    }
    case 'contact': {
      if (c.kind !== 'contact') return;
      // Loaded on use (as elsewhere): the module needs the native side at import time.
      const { Contact } = await import('expo-contacts');
      const parts = c.name.split(' ');
      const shown = await launchOutcome(
        Contact.presentCreateForm({
          givenName: parts[0],
          familyName: parts.slice(1).join(' ') || undefined,
          company: c.org || undefined,
          phones: c.phone ? [{ label: 'mobile', number: c.phone }] : undefined,
          emails: c.email ? [{ label: 'work', address: c.email }] : undefined,
        }),
      );
      if (shown.state === 'failed') couldNot('open your Contacts app');
      return;
    }
  }
}
