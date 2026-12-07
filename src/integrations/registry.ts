/**
 * Every phone integration and its switches, for Settings → Connections (one row each, with its
 * own switches). Values live in prefs.ts. `needs` is shown under the row when the integration
 * can't run yet ("Needs Notification access").
 */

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
    name: 'Calendar',
    description: 'Answer from your calendar and add or change events after you confirm.',
    switches: [
      { id: 'read', label: 'Read my calendar', default: true },
      { id: 'write', label: 'Add and change events', default: true },
    ],
    needs: 'Calendar permission (asked the first time)',
    access: ['calendar'],
  },
  {
    id: 'alarms',
    name: 'Alarms and timers',
    description: 'Set alarms and timers in your Clock app.',
    switches: [{ id: 'set', label: 'Set alarms and timers', default: true }],
    androidOnly: true,
  },
  {
    id: 'phone',
    name: 'Phone controls',
    description:
      'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify". Wi-Fi, Bluetooth, mobile data and airplane mode open their switch: Android doesn’t let apps flip them.',
    descriptionIphone:
      'Open the common apps by name, the torch and the screen brightness, and "play X on Spotify" or "on YouTube": the app opens at the search, and a song from your music library plays at once. iPhone lets apps change nothing else of the phone or see which apps are installed; asked for another switch, Sidekick says where it is.',
    switches: [
      { id: 'apps', label: 'Open apps by name', default: true, iphone: true },
      { id: 'torch', label: 'Torch', default: true, iphone: true },
      { id: 'volume', label: 'Volume and ringer', default: true },
      { id: 'dnd', label: 'Do Not Disturb', default: true },
      {
        id: 'brightness',
        label: 'Screen brightness, rotation and timeout',
        default: true,
        iphone: true,
      },
      { id: 'panels', label: 'Open Wi-Fi, Bluetooth, data and airplane switches', default: true },
      {
        id: 'play',
        label: 'Play songs, albums and podcasts by name',
        default: true,
        iphone: true,
      },
    ],
    androidOnly: true,
    needs: 'Do Not Disturb access and "Modify system settings" (asked the first time)',
    needsIphone: 'Media & Apple Music, for songs in your music library (asked the first time)',
    access: ['dnd', 'writeSettings'],
  },
  {
    id: 'phoneInfo',
    name: 'Phone info',
    description:
      'Battery, storage, memory, what is switched on (Bluetooth, Wi-Fi, sound, display), steps and screen time when you ask; read or copy the clipboard; ring the phone when you can’t find it.',
    switches: [
      { id: 'battery', label: 'Battery, storage and phone status', default: true, iphone: true },
      { id: 'steps', label: 'Steps (from the phone’s step counter)', default: true, iphone: true },
      { id: 'screenTime', label: 'Screen time per app', default: true },
      { id: 'clipboard', label: 'Read and copy the clipboard', default: true },
      { id: 'findPhone', label: 'Find my phone (rings for 30 s)', default: true },
    ],
    androidOnly: true,
    needs: 'Physical activity for steps and Usage access for screen time (asked the first time)',
    needsIphone: 'Motion & Fitness for steps (asked the first time)',
    access: ['usage'],
  },
  {
    id: 'appLinks',
    name: 'Other apps',
    description:
      'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web. You finish in that app.',
    descriptionIphone:
      'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web. You finish in that app.',
    switches: [
      { id: 'rides', label: 'Rides', default: true, iphone: true },
      { id: 'search', label: 'Search and Waze', default: true, iphone: true },
    ],
    androidOnly: true,
  },
  {
    id: 'automations',
    name: 'Your automations',
    description: 'Run your own Tasker tasks by name.',
    descriptionIphone: 'Run your own shortcuts from the Shortcuts app by name.',
    switches: [{ id: 'run', label: 'Run my automations by name', default: true }],
    needs: 'Tasker, with Preferences → Misc → Allow External Access turned on',
    needsIphone: 'A shortcut with that name in the Shortcuts app',
  },
  {
    id: 'health',
    name: 'Health',
    description:
      'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data. Read when you ask; nothing is stored or sent.',
    switches: [{ id: 'read', label: 'Read health data when asked', default: true }],
    needs: 'Health Connect, and its permission for each kind of data (asked the first time)',
    needsIphone: 'Apple Health permission for each kind of data (asked the first time)',
  },
  {
    id: 'contacts',
    name: 'Contacts',
    description:
      'Find numbers and email addresses for the people you name, and change or delete a contact after you confirm.',
    switches: [
      { id: 'read', label: 'Look up contacts', default: true },
      { id: 'birthdays', label: 'Answer about birthdays', default: true },
      { id: 'write', label: 'Change and delete contacts (you confirm each one)', default: true },
    ],
    needs: 'Contacts permission (asked the first time)',
    access: ['contacts', 'contactsWrite'],
  },
  {
    id: 'calls',
    name: 'Phone calls',
    description: 'Call someone after you tap Call.',
    switches: [
      { id: 'direct', label: 'Call straight away (no dialler step)', default: true },
      {
        id: 'log',
        label: 'Who called and missed calls (when Sidekick is your assistant)',
        default: true,
      },
    ],
    androidOnly: true,
    needs: 'Phone permission for straight-away calls (asked the first time)',
    access: ['assistant'],
  },
  {
    id: 'maps',
    name: 'Maps and directions',
    description: 'Start directions in your maps app.',
    switches: [{ id: 'navigate', label: 'Open directions', default: true }],
  },
  {
    id: 'media',
    name: 'Music and media',
    description: "Play, pause, skip, jump ahead or back, and tell you what's playing.",
    descriptionIphone:
      "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app. Other apps can't be controlled on iPhone.",
    switches: [
      { id: 'control', label: 'Control playback', default: true, iphone: true },
      { id: 'nowPlaying', label: "Say what's playing", default: true, iphone: true },
    ],
    androidOnly: true,
    needs: 'Notification access',
    needsIphone: 'Media & Apple Music (asked the first time)',
    access: ['notifications'],
  },
  {
    id: 'notifications',
    name: 'Notifications',
    description:
      'Read your notifications to you when you ask. Nothing is kept unless you turn on the memory source.',
    switches: [{ id: 'read', label: 'Read notifications when asked', default: true }],
    androidOnly: true,
    needs: 'Notification access',
    access: ['notifications'],
  },
  {
    id: 'messages',
    name: 'Messages',
    description:
      'WhatsApp, Messages, Telegram, Signal: read new messages, reply from the chat, start new conversations.',
    switches: [
      { id: 'read', label: 'Read new messages when asked', default: true },
      { id: 'reply', label: 'Reply from Sidekick (through the notification)', default: true },
      { id: 'compose', label: 'Write new messages (opens the app ready to send)', default: true },
      {
        id: 'sms',
        label: 'Read texts and send them directly (when Sidekick is your assistant)',
        default: true,
      },
    ],
    androidOnly: true,
    needs: 'Notification access for reading and replying',
    access: ['notifications', 'assistant'],
  },
  {
    id: 'email',
    name: 'Email (Gmail)',
    description: 'Send emails you approve from your Gmail account. Sidekick cannot read your mail.',
    switches: [{ id: 'send', label: 'Send emails from Sidekick', default: true }],
    androidOnly: true,
    needs: 'Sign in with Google the first time you send',
    google: 'gmail',
  },
  {
    id: 'googleTasks',
    name: 'Google Tasks',
    description:
      'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways. Sends only the to-do titles, dates and done state.',
    switches: [{ id: 'sync', label: 'Sync with Google Tasks', default: false }],
    androidOnly: true,
    needs: 'Sign in with Google',
    google: 'tasks',
  },
  {
    id: 'driveBackup',
    name: 'Google Drive backup',
    description:
      'Save your Sidekick export to your Google Drive. Sidekick can only see the backup files it made.',
    switches: [{ id: 'backup', label: 'Back up to Google Drive', default: false }],
    androidOnly: true,
    needs: 'Sign in with Google',
    google: 'drive',
  },
];

export function integration(id: string): Integration | undefined {
  return INTEGRATIONS.find((i) => i.id === id);
}
