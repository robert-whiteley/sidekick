/**
 * Every phone integration and its switches, for Settings → Connections (one row each, with its
 * own switches). Values live in prefs.ts. `needs` is shown under the row when the integration
 * can't run yet ("Needs Notification access").
 */

import { tx } from '@/i18n';

/** The permissions integrations run on (engine/access.ts). */
export type AccessId =
  | 'calendar'
  | 'contacts'
  | 'contactsWrite'
  | 'notifications'
  | 'usage'
  | 'dnd'
  | 'writeSettings'
  | 'assistant'
  | 'reminders'
  | 'photos'
  | 'location'
  | 'phoneCalls'
  | 'alerts';

export type IntegrationSwitch = {
  id: string;
  label: string;
  default: boolean;
  /** Also works on iPhone, though the rest of an Android-only integration doesn't. */
  iphone?: boolean;
};

export type Integration = {
  id: string;
  name: string;
  /** One plain sentence for the Settings row. */
  description: string;
  /** The sentence on iPhone, when the feature works differently there. */
  descriptionIphone?: string;
  switches: IntegrationSwitch[];
  androidOnly?: boolean;
  needs?: string;
  /** `needs` on iPhone, when it differs. */
  needsIphone?: string;
  /**
   * The permissions it runs on (engine/access.ts): its page shows whether each is allowed, with
   * an Allow button, and a request that needs one asks in the chat and then carries on.
   */
  access?: AccessId[];
  /**
   * Uses the optional Google sign-in: hidden as "Not set up yet" until the OAuth client id is
   * configured (google.ts googleConfigured). Turning its switch on must go through
   * `connectGoogle(feature)`, which asks Google for just that scope first.
   */
  google?: 'gmail' | 'tasks' | 'drive';
};

export const INTEGRATIONS: Integration[] = [
  {
    id: 'calendar',
    name: tx('Calendar'),
    description: tx('Answer from your calendar and add or change events after you confirm.'),
    switches: [
      { id: 'read', label: tx('Read my calendar'), default: true },
      { id: 'write', label: tx('Add and change events'), default: true },
    ],
    needs: tx('Calendar permission (asked the first time)'),
    access: ['calendar'],
  },
  {
    id: 'alarms',
    name: tx('Alarms and timers'),
    description: tx('Set alarms and timers in your Clock app.'),
    switches: [{ id: 'set', label: tx('Set alarms and timers'), default: true }],
    androidOnly: true,
  },
  {
    id: 'phone',
    name: tx('Phone controls'),
    description: tx(
      'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify". Wi-Fi, Bluetooth, mobile data and airplane mode open their switch: Android doesn’t let apps flip them.',
    ),
    descriptionIphone: tx(
      'Open the common apps by name, the torch and the screen brightness, and "play X on Spotify" or "on YouTube": the app opens at the search, and a song from your music library plays at once. iPhone lets apps change nothing else of the phone or see which apps are installed; asked for another switch, Sidekick says where it is.',
    ),
    switches: [
      { id: 'apps', label: tx('Open apps by name'), default: true, iphone: true },
      { id: 'torch', label: tx('Torch'), default: true, iphone: true },
      { id: 'volume', label: tx('Volume and ringer'), default: true },
      { id: 'dnd', label: tx('Do Not Disturb'), default: true },
      {
        id: 'brightness',
        label: tx('Screen brightness, rotation and timeout'),
        default: true,
        iphone: true,
      },
      {
        id: 'panels',
        label: tx('Open Wi-Fi, Bluetooth, data and airplane switches'),
        default: true,
      },
      {
        id: 'play',
        label: tx('Play songs, albums and podcasts by name'),
        default: true,
        iphone: true,
      },
    ],
    androidOnly: true,
    needs: tx('Do Not Disturb access and "Modify system settings" (asked the first time)'),
    needsIphone: tx('Media & Apple Music, for songs in your music library (asked the first time)'),
    access: ['dnd', 'writeSettings'],
  },
  {
    id: 'phoneInfo',
    name: tx('Phone info'),
    description: tx(
      'Battery, storage, memory, what is switched on (Bluetooth, Wi-Fi, sound, display), steps and screen time when you ask; read or copy the clipboard; ring the phone when you can’t find it.',
    ),
    switches: [
      {
        id: 'battery',
        label: tx('Battery, storage and phone status'),
        default: true,
        iphone: true,
      },
      {
        id: 'steps',
        label: tx('Steps (from the phone’s step counter)'),
        default: true,
        iphone: true,
      },
      { id: 'screenTime', label: tx('Screen time per app'), default: true },
      { id: 'clipboard', label: tx('Read and copy the clipboard'), default: true },
      { id: 'findPhone', label: tx('Find my phone (rings for 30 s)'), default: true },
    ],
    androidOnly: true,
    needs: tx(
      'Physical activity for steps and Usage access for screen time (asked the first time)',
    ),
    needsIphone: tx('Motion & Fitness for steps (asked the first time)'),
    access: ['usage'],
  },
  {
    id: 'appLinks',
    name: tx('Other apps'),
    description: tx(
      'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web. You finish in that app.',
    ),
    descriptionIphone: tx(
      'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web. You finish in that app.',
    ),
    switches: [
      { id: 'rides', label: tx('Rides'), default: true, iphone: true },
      { id: 'search', label: tx('Search and Waze'), default: true, iphone: true },
    ],
    androidOnly: true,
  },
  {
    id: 'automations',
    name: tx('Your automations'),
    description: tx('Run your own Tasker tasks by name.'),
    descriptionIphone: tx('Run your own shortcuts from the Shortcuts app by name.'),
    switches: [{ id: 'run', label: tx('Run my automations by name'), default: true }],
    needs: tx('Tasker, with Preferences → Misc → Allow External Access turned on'),
    needsIphone: tx('A shortcut with that name in the Shortcuts app'),
  },
  {
    id: 'health',
    name: tx('Health'),
    description: tx(
      'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data. Read when you ask; nothing is stored or sent.',
    ),
    switches: [{ id: 'read', label: tx('Read health data when asked'), default: true }],
    needs: tx('Health Connect, and its permission for each kind of data (asked the first time)'),
    needsIphone: tx('Apple Health permission for each kind of data (asked the first time)'),
  },
  {
    id: 'contacts',
    name: tx('Contacts'),
    description: tx(
      'Find numbers and email addresses for the people you name, and change or delete a contact after you confirm.',
    ),
    switches: [
      { id: 'read', label: tx('Look up contacts'), default: true },
      { id: 'birthdays', label: tx('Answer about birthdays'), default: true },
      {
        id: 'write',
        label: tx('Save, change and delete contacts (you confirm each one)'),
        default: true,
      },
    ],
    needs: tx('Contacts permission (asked the first time)'),
    access: ['contacts', 'contactsWrite'],
  },
  {
    id: 'calls',
    name: tx('Phone calls'),
    description: tx('Call someone after you tap Call.'),
    switches: [
      { id: 'direct', label: tx('Call straight away (no dialler step)'), default: true },
      {
        id: 'log',
        label: tx('Who called and missed calls (when Sidekick is your assistant)'),
        default: true,
      },
    ],
    androidOnly: true,
    needs: tx('Phone permission for straight-away calls (asked the first time)'),
    access: ['assistant'],
  },
  {
    id: 'maps',
    name: tx('Maps and directions'),
    description: tx('Start directions in your maps app.'),
    switches: [{ id: 'navigate', label: tx('Open directions'), default: true }],
  },
  {
    id: 'media',
    name: tx('Music and media'),
    description: tx("Play, pause, skip, jump ahead or back, and tell you what's playing."),
    descriptionIphone: tx(
      "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app. Other apps can't be controlled on iPhone.",
    ),
    switches: [
      { id: 'control', label: tx('Control playback'), default: true, iphone: true },
      { id: 'nowPlaying', label: tx("Say what's playing"), default: true, iphone: true },
    ],
    androidOnly: true,
    needs: tx('Notification access'),
    needsIphone: tx('Media & Apple Music (asked the first time)'),
    access: ['notifications'],
  },
  {
    id: 'notifications',
    name: tx('Notifications'),
    description: tx(
      'Read your notifications to you when you ask. Nothing is kept unless you turn on the memory source.',
    ),
    switches: [{ id: 'read', label: tx('Read notifications when asked'), default: true }],
    androidOnly: true,
    needs: tx('Notification access'),
    access: ['notifications'],
  },
  {
    id: 'messages',
    name: tx('Messages'),
    description: tx(
      'WhatsApp, Messages, Telegram, Signal: read new messages, reply from the chat, start new conversations.',
    ),
    switches: [
      { id: 'read', label: tx('Read new messages when asked'), default: true },
      { id: 'reply', label: tx('Reply from Sidekick (through the notification)'), default: true },
      {
        id: 'compose',
        label: tx('Write new messages (opens the app ready to send)'),
        default: true,
      },
      {
        id: 'sms',
        label: tx('Read texts and send them directly (when Sidekick is your assistant)'),
        default: true,
      },
    ],
    androidOnly: true,
    needs: tx('Notification access for reading and replying'),
    access: ['notifications', 'assistant'],
  },
  {
    id: 'email',
    name: tx('Email (Gmail)'),
    description: tx(
      'Send emails you approve from your Gmail account. Sidekick cannot read your mail.',
    ),
    switches: [{ id: 'send', label: tx('Send emails from Sidekick'), default: true }],
    androidOnly: true,
    needs: tx('Sign in with Google the first time you send'),
    google: 'gmail',
  },
  {
    id: 'googleTasks',
    name: tx('Google Tasks'),
    description: tx(
      'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways. Sends only the to-do titles, dates and done state.',
    ),
    switches: [{ id: 'sync', label: tx('Sync with Google Tasks'), default: false }],
    androidOnly: true,
    needs: tx('Sign in with Google'),
    google: 'tasks',
  },
  {
    id: 'driveBackup',
    name: tx('Google Drive backup'),
    description: tx(
      'Save an encrypted backup to your Google Drive, under a passphrase you choose. Sidekick can only see the backup files it made.',
    ),
    switches: [{ id: 'backup', label: tx('Back up to Google Drive'), default: false }],
    androidOnly: true,
    needs: tx('Sign in with Google'),
    google: 'drive',
  },
];

export function integration(id: string): Integration | undefined {
  return INTEGRATIONS.find((i) => i.id === id);
}
