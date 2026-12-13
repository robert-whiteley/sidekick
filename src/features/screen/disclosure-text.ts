/**
 * The prominent disclosure texts for "Read the screen text" (Play User Data policy: in the app,
 * in normal use, its own screen, says what is accessed and how it is used, needs an affirmative
 * tap, and back or home is not consent). Wording from docs/research/accessibility-service.md. A
 * change to any of it bumps DISCLOSURE_VERSION (screen-service-logic.ts) so everyone is asked again,
 * and means the Play Console declaration and its video are redone (docs/local-work-needed.md).
 * Each line is one t() call so the language tables (src/i18n/locales) hold it.
 */
import { t } from '@/i18n';

export type DisclosureText = {
  title: string;
  paragraphs: string[];
  agree: string;
  notNow: string;
};

export function screenDisclosure(): DisclosureText {
  return {
    title: t('Let Sidekick read the text on your screen?'),
    paragraphs: [
      t(
        'Sidekick uses Android’s Accessibility service to read the text shown on your screen, including text from other apps, such as messages, web pages and emails, when you ask it a question like “what’s on my screen?” or “summarise this”. It does this only when you ask. It does not tap, type or change anything in other apps, and it does not take screenshots with this service.',
      ),
      t(
        'The text is read and answered on your phone by Sidekick’s on-device model. It is not sent to us or to anyone else, and Sidekick has no servers. It is kept only until you close the answer (up to 2 hours for “recent screens”; you can clear it any time). Some apps hide their text from every app that is not a screen reader; Sidekick will not see that. You can exclude apps in Settings, and switch this off any time in Android’s Accessibility settings.',
      ),
      t(
        'This is not an accessibility tool. Android will warn that the service can “see what’s on your screen”. That is correct: it can see it, and this is the only way Sidekick uses that access.',
      ),
    ],
    agree: t('Agree and continue'),
    notNow: t('Not now'),
  };
}

export function memoryDisclosure(): DisclosureText {
  return {
    title: t('Let Sidekick remember what you see on screen?'),
    paragraphs: [
      t(
        'Sidekick can also remember the text you see in apps, so you can search it later (“what did Sam say about the book?”). While this is on, it reads the text of each screen you look at, not only when you ask. It keeps it on this phone, encrypted, for 7 days (you choose), skips password fields and the apps you exclude, and deletes it when you tell it to.',
      ),
      t(
        'It is not included in backups or in Export everything unless you turn that on. Nothing is sent anywhere. This is off until you agree below.',
      ),
    ],
    agree: t('Agree and continue'),
    notNow: t('Not now'),
  };
}

export function guideText() {
  return {
    title: t('Turn it on in Android'),
    body: t(
      'Android opens its Accessibility settings. Find Sidekick (under Downloaded apps or Installed apps), turn it on and confirm. Android will warn you; that is the warning explained on the last screen.',
    ),
    open: t('Open Android settings'),
    done: t('Done'),
  };
}
