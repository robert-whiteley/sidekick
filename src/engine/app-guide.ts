/**
 * What Sidekick is and how it is used, described once: the chat screen's controls, the screens,
 * and what it can do (each line tied to the catalog tools behind it, tools-logic.ts). When the
 * model sorts a request as a question about the app itself (the help tool), this guide and the
 * app's state now (what is switched on, which optional models are installed, the platform) go
 * into the answer prompt, and the model writes the answer from them: nothing here is said as it
 * stands. Before this the reply to "what can you do?" was one fixed paragraph, twice in a row,
 * and questions about the app's own buttons got made-up answers (phone, 1.0.1).
 *
 * Kept true by __tests__/app-guide-test.ts: every control names the screen file it is on and a
 * text that must be in that file, every button label on the composer and the header belongs to
 * a control, every catalog tool belongs to exactly one line of CAN_DO, and the Memory pages are
 * the Memory screen's tabs.
 *
 * Pure. English only for now, like the prompts.
 */
import type { Os } from './platform-text';
import { SECTION_NAMES } from './settings-registry';
import { MEMORY_PAGES, type MemoryPage } from './tools-logic';

export type GuideControl = {
  id: string;
  /** One line for the model: where it is and what it does. */
  says?: string;
  /** More for the AI, kept with the line: how it works, what it costs, when to suggest it. */
  detail?: string;
  /** The screen's source file, and texts in it that show the control exists as described. */
  file: string;
  marks: string[];
  /**
   * Where the control is, checked against the screen's layout by the test: the header's left
   * (the Online pill, Off the record) or right (the buttons beside More), the bottom row (by the
   * message box), a sheet or page the header opens, or the camera view. The line may only say
   * "top left", "top right" or "bottom" for the matching place.
   */
  where: 'header-left' | 'header-right' | 'bottom' | 'sheet' | 'camera' | 'bar';
  /** The control's names as the screen shows them (the t() calls there); the line must use them. */
  labels?: string[];
  /** Not on the iPhone app (ADR 0006). */
  androidOnly?: boolean;
  /** The iPhone’s wording, when it differs: the whole line, in place of says and detail. */
  ios?: string;
};

const COMPOSER = 'src/features/ask/Composer.tsx';
const CAMERA_VIEW = 'src/features/ask/AskCameraView.tsx';
const HEADER = 'src/features/ask/ChatHeader.tsx';

export const CONTROLS: GuideControl[] = [
  {
    id: 'online',
    says:
      'Online pill (top left): tap it to switch Online lookup on or off; it reads Offline ' +
      'when off or without internet.',
    file: HEADER,
    marks: ['<OnlineBadge used={webUsed} />'],
    where: 'header-left',
    labels: ['Online'],
  },
  {
    id: 'off-record',
    says:
      'Off the record button (top left, beside the Online pill): while on, nothing in the ' +
      'chat is saved, though questions still use what is remembered; tap it again to leave. ' +
      'It is a button here, not only a setting.',
    file: HEADER,
    marks: [
      "accessibilityLabel={t('Off the record')}",
      "accessibilityHint={t('Nothing in this chat is saved while it is on')}",
    ],
    where: 'header-left',
    labels: ['Off the record'],
  },
  {
    id: 'speaker',
    says: 'Spoken answers button (top right, speaker): reads answers aloud, or mutes them.',
    file: HEADER,
    marks: ["t('Stop speaking and mute answers')", "t('Spoken answers on. Tap to mute.')"],
    where: 'header-right',
  },
  {
    id: 'listen',
    says:
      'Context button (top right): Hearing listens in the background, keeps notes of ' +
      'conversations and answers to its wake phrase; Seeing is the live camera.',
    detail:
      'Everything heard is turned into text on the phone; nothing is sent anywhere. It uses ' +
      'more battery while on.',
    file: HEADER,
    marks: ["t('Hearing')", "t('Context')"],
    where: 'header-right',
    labels: ['Context', 'Hearing', 'Seeing'],
    androidOnly: true,
  },
  {
    id: 'tasks',
    says: 'Tasks button (clock, top right): jobs running or done in the background, like deep research.',
    file: HEADER,
    marks: ["t('Tasks')"],
    where: 'header-right',
    labels: ['Tasks'],
  },
  {
    id: 'menu',
    says: 'More button (top right): Memory, Live captions (speech as large text), Settings, About.',
    file: HEADER,
    marks: [
      "accessibilityLabel={t('More')}",
      "t('Memory')",
      "t('Live captions')",
      "t('Settings')",
      "t('About')",
    ],
    where: 'header-right',
    labels: ['More', 'Memory', 'Live captions', 'Settings', 'About'],
  },
  {
    id: 'camera',
    says:
      'Camera button (bottom left, hidden while text is typed): opens the camera view. The ' +
      'round button takes a photo, which waits above the message box until Send.',
    file: COMPOSER,
    marks: ["accessibilityLabel={t('Camera')}"],
    where: 'bottom',
    labels: ['Camera'],
  },
  {
    id: 'attach',
    says:
      'Paperclip (in the message box): attaches a file to ask about (a document, spreadsheet, ' +
      'picture, recording, video or any file). It waits above the message box until Send.',
    file: COMPOSER,
    marks: ["accessibilityLabel={t('Attach a file')}"],
    where: 'bottom',
  },
  {
    id: 'mic',
    says:
      'Microphone button (in the message box): tap it to dictate; it becomes Send, and Stop ' +
      'dictating beside it keeps the words to edit. Or hold it while talking and let go to ' +
      'send (slide away to keep the words).',
    file: COMPOSER,
    marks: [
      "dictating ? t('Send') : micOn ? t('Listening, tap when done') : t('Talk')",
      // The "Listening 0:12" line above the field, named for a screen reader.
      "t('Listening. {hint}', { hint: t(hint) })",
      "accessibilityLabel={t('Stop dictating')}",
      'onPressIn={(e) => onMicIn(touchAt(e))}',
    ],
    where: 'bottom',
    labels: ['Stop dictating'],
  },
  {
    id: 'voice-chat',
    says:
      'Voice chat button (bottom right): talk back and forth; it listens, answers out loud ' +
      'and listens again until stopped.',
    file: COMPOSER,
    marks: ["t('Voice chat')", "t('Stop voice chat')"],
    where: 'bottom',
    labels: ['Voice chat'],
  },
  {
    id: 'send',
    says:
      'Send arrow (once there is text or an attachment); Return makes a new line. While an ' +
      'answer is written a Stop button shows; a message sent then waits above the message box ' +
      'with Send now, Edit and Remove.',
    file: COMPOSER,
    marks: [
      "accessibilityLabel={t('Send')}",
      "accessibilityLabel={t('Stop')}",
      'It waits until this answer is finished',
    ],
    where: 'bottom',
    labels: ['Send', 'Stop'],
  },
  {
    id: 'camera-view',
    says:
      'The camera button opens the camera full screen for one photo. Context (top right), ' +
      'Seeing switch: live video, so Sidekick sees what the camera sees and can watch for ' +
      'things. Switch it off to stop.',
    detail: 'Video and frames stay on the phone. Filming uses battery and storage while it is on.',
    file: CAMERA_VIEW,
    marks: ["t('Take photo')", "t('Close camera')"],
    where: 'camera',
    ios:
      'The camera button opens the camera full screen for one photo. Context (top right), ' +
      'Seeing switch: while Sidekick is open it sees what the camera sees, can answer about ' +
      'it and can watch for things. Nothing is recorded or kept; it stops when the app ' +
      'leaves the screen.',
  },
  {
    id: 'camera-controls',
    says: 'Camera view: pinch to zoom, tap to focus, double tap to flip; buttons for flash, timer, light, grid, video.',
    file: CAMERA_VIEW,
    marks: ["t('Light')", "t('Video mode')"],
    where: 'camera',
  },
  {
    id: 'settings',
    says: 'Settings: in the More button (top right).',
    file: HEADER,
    marks: ["t('Settings')"],
    where: 'header-right',
    labels: ['Settings', 'More'],
  },
  {
    id: 'live-badge',
    says: '',
    file: HEADER,
    marks: ["t('Seeing')"],
    where: 'sheet',
    androidOnly: true,
  },
  {
    id: 'screen-bar',
    says:
      'After the assistant gesture a bar shows the screenshot of the screen that was open: ' +
      'Read aloud speaks its words, Pick a part asks about a box dragged over it, Save keeps it.',
    file: 'src/features/ask/ScreenGrabBar.tsx',
    marks: ["title: t('Read aloud')", "title: t('Pick a part')", "title: t('Save')"],
    where: 'bar',
    labels: ['Read aloud', 'Pick a part', 'Save'],
    androidOnly: true,
  },
  {
    id: 'off-record-banner',
    says: 'While Off the record is on, a line under the top bar says so.',
    file: HEADER,
    marks: ["accessibilityLabel={t('Off the record. Nothing here is saved.')}"],
    where: 'bar',
    labels: ['Off the record'],
  },
];

/** The Memory screen's pages, by the tab's label (src/app/memory/index.tsx TABS). */
export const MEMORY_TABS: { tab: string; label: string; says: string; page?: MemoryPage }[] = [
  { tab: 'you', label: 'You', says: 'facts about the user', page: 'facts' },
  { tab: 'people', label: 'People', says: 'the people heard or named', page: 'people' },
  { tab: 'todos', label: 'To-dos', says: 'reminders and to-dos', page: 'todos' },
  {
    tab: 'inbox',
    label: 'Remember',
    says: 'kept',
  },
  { tab: 'notes', label: 'Notes', says: 'notes', page: 'notes' },
  { tab: 'timeline', label: 'Timeline', says: 'everything remembered, by time', page: 'timeline' },
  {
    tab: 'did',
    label: 'Activity',
    says: 'what Sidekick did, each row opening its item',
  },
  { tab: 'saved', label: 'Saved', says: 'saved items', page: 'saved' },
  { tab: 'storage', label: 'Storage', says: 'the space used' },
];

/** The Memory tab that show_saved's page opens. */
export function memoryTab(page: string): { tab: string; label: string } {
  const t = MEMORY_TABS.find((x) => x.page === page) ?? MEMORY_TABS[0];
  return { tab: t.tab, label: t.label };
}

/** What switches and installs change what Sidekick can do right now (about-app.ts reads them). */
export type GuideState = {
  os: Os;
  online: boolean;
  listening: boolean;
  liveCamera: boolean;
  /** The optional picture model is installed. */
  pictureModel: boolean;
  phoneSearch: boolean;
  locationMemory: boolean;
  speakAnswers: boolean;
  calendar: boolean;
  /** Smart home (the user's Home Assistant box) is switched on. */
  smartHome?: boolean;
  /** A mailbox is connected (Settings → Connections → Mail). */
  mail?: boolean;
  /** Health data can be read in this build (false: Android without Health Connect, 1.0.3). */
  health?: boolean;
  messages: boolean;
  email: boolean;
};

export type GuideAbility = {
  /** What it can do, a few words. */
  says: string;
  /** More for the AI, kept with the line: how it works, what it costs, when to suggest it. */
  detail?: string;
  /** The catalog tools behind it (every tool is in exactly one line; tested). */
  tools: string[];
  /** Not on the iPhone app, or the iPhone's wording. */
  ios?: false | string;
  /** What this needs that is off or missing now, or null. */
  needs?: (s: GuideState) => Need | null;
};

/** What stands between a feature and the user now: the kind says what to offer. */
export const NEED_KINDS = ['download', 'permission', 'setting', 'unavailable'] as const;
export type Need = {
  kind: (typeof NEED_KINDS)[number];
  what: string;
  /** What the user is told, in words of their own, when an answer left the need out. */
  offer?: string;
};
const need = (kind: Need['kind'], what: string, offer?: string): Need => ({ kind, what, offer });

/** A feature's state on this platform now: ready, or the kind of thing it waits for. */
export type Capability = {
  tool: string;
  state: 'ready' | Need['kind'];
  /** What the line says it does. */
  says: string;
  /** What is needed, when not ready. */
  what?: string;
};

const android = (s: GuideState) => s.os === 'android';

export const CAN_DO: GuideAbility[] = [
  {
    // Several things in one message: multi-logic.ts.
    says:
      'answer questions, write and plan, in the chat or by voice; several ' +
      'things asked at once are done in turn',
    tools: ['repeat', 'speech_speed', 'card'],
  },
  {
    says:
      'remember what the user tells you, find what was said, seen or noted earlier, recap a ' +
      'day or a topic, show your Memory pages, and keep, find, edit or delete notes',
    tools: ['memory_search', 'recap', 'remember', 'show_saved', 'play_recording', 'note'],
  },
  {
    says:
      'look at a photo taken or attached and answer about it, read its text, scan QR ' +
      'codes and barcodes, and edit it (rotate, straighten, crop, brighten, black and white, ' +
      'watercolour or sketch look, background remove/blur, sticker, erase, sharpen), and reverse-search it with Google Lens ' +
      '(DuckDuckGo has none)',
    tools: ['last_photo', 'scan', 'edit_photo', 'lens_search'],
    ios: 'look at a photo taken or attached here and answer about it, read its text, and scan QR codes and barcodes',
  },
  {
    says:
      'read and answer about attached files (documents, spreadsheets with exact sums, ' +
      'recordings, videos) and about text the user copied',
    tools: ['clipboard'],
  },
  {
    says:
      'with the live camera on: say what it sees now, watch for something and say when it ' +
      'appears, and change its frame rate and detail',
    tools: ['look_now', 'look', 'watch', 'stop_watching', 'list_watches'],
    ios:
      'with the live camera on and Sidekick open: say what it sees now, and watch for ' +
      'something and say when it appears',
    needs: (s) => (s.liveCamera ? null : need('setting', 'the live camera is off now')),
  },
  {
    says:
      'take a photo or short video, and set the camera’s lens (front, wide, telephoto), ' +
      'zoom, flash, self-timer',
    tools: ['camera', 'camera_setting'],
  },
  {
    says:
      'Listen: listen in the background, keep notes of conversations, and give meeting notes ' +
      'with action items when asked',
    tools: ['listening', 'name_voice'],
    ios: false,
    needs: (s) => (s.listening ? null : need('setting', 'Listen is off now')),
  },
  {
    says: 'draw a new picture on the phone',
    tools: ['make_picture'],
    ios: false,
    needs: (s) =>
      s.pictureModel
        ? null
        : need(
            'download',
            'NOT DOWNLOADED YET (one-time, 0.7 GB): say so and offer it, Settings → Make pictures',
            'Drawing pictures needs a one-time 0.7 GB download (Settings → Make pictures). Want me to start it?',
          ),
  },
  {
    says:
      "find a photo or file in the phone's gallery and chosen folders, say what it shows, " +
      'then share, rename, move, delete or open it',
    tools: ['find_on_phone', 'file_action'],
    needs: (s) =>
      s.phoneSearch ? null : need('setting', 'Phone search is off: Settings → Phone search'),
  },
  {
    says: 'make files (PDF, Word, spreadsheet, slides, calendar, CSV and more)',
    tools: ['save_as'],
  },
  {
    says:
      'as the phone’s assistant: answer about the screen that was open or a part picked on ' +
      'it, and read it out loud, part by part; answer or decline a call by voice when driving or walking; ' +
      'a Sidekick keyboard that types by voice in any app; any app’s text',
    tools: ['screen_text', 'reading'],
    ios: false,
  },
  {
    says:
      'write messages and emails and send them after the user agrees, phone someone, read ' +
      'out messages, texts and missed calls, give a contact’s number, and add, change or ' +
      'delete a contact',
    tools: [
      'message',
      'email',
      'call',
      'draft',
      'reply_message',
      'read_messages',
      'texts',
      'calls',
      'call_back',
      'missed',
      'contact_number',
      'add_contact',
      'change_contact',
      'delete_contact',
    ],
    ios: 'write messages and emails for the user to send, phone someone, give a contact’s number, and add, change or delete a contact',
    needs: (s) =>
      android(s) && !s.messages
        ? need('permission', 'reading messages is off: Settings → Connections')
        : null,
  },
  {
    says:
      'read, add, move and delete calendar events, set reminders and to-dos, read, tick ' +
      'off, change and delete them, set alarms and timers, and say birthdays',
    tools: [
      'calendar',
      'event',
      'move_event',
      'delete_event',
      'reminder',
      'todo_list',
      'alarm',
      'timer',
      'birthdays',
    ],
    ios:
      'read, add, move and delete calendar events, set reminders and to-dos (in the ' +
      'iPhone’s Reminders app when chosen in Settings → Connections), read, tick off, ' +
      'change and delete them, and say birthdays',
    needs: (s) =>
      s.calendar
        ? null
        : need('permission', 'the calendar is not connected: Settings → Connections'),
  },
  {
    says: 'routines: do something later or regularly, such as every morning or when a message comes',
    tools: ['routine'],
    ios: false,
  },
  {
    says:
      'start directions, plan a trip as links (flights, trains, routes), find a table, hotel, ' +
      'tickets, a price, takeaway, parking, a recipe or a film as links, order a ride, search in ' +
      'other apps, play and control music, open apps and the Camera app',
    tools: [
      'navigate',
      'trip',
      'links',
      'ride',
      'app_search',
      'play',
      'media',
      'open_app',
      'camera_app',
    ],
    ios: 'start directions, plan a trip as tappable links, find tables, hotels, tickets and prices as links, order a ride and search in other apps',
  },
  {
    says:
      'phone controls: torch, volumes, ringer, do not disturb, brightness, auto-rotate, ' +
      'screen timeout, Bluetooth and Wi-Fi switches, the phone’s settings pages; the ' +
      'phone’s state (battery, memory, what is on or connected, Android version, apps, ' +
      'screen time); ring the phone to find it',
    tools: ['phone_setting', 'phone_info', 'find_phone'],
    ios:
      'the torch and screen brightness (iPhone lets apps change nothing else of the phone; ' +
      'Sidekick says where each switch is); say the battery, memory, brightness, iOS version',
  },
  {
    says: 'run one of the user’s own Tasker tasks by its name',
    ios:
      'run one of the user’s own shortcuts from the Shortcuts app by its exact name (a ' +
      'shortcut made there once can do what iOS bars apps from: alarms, timers, Focus, Apple Home)',
    tools: ['run_automation'],
  },
  {
    says:
      'answer about steps, distance, sleep, heart rate and workouts from Health Connect ' +
      '(read when asked, not stored)',
    ios:
      'answer about steps, distance, sleep, heart rate and workouts from Apple Health ' +
      '(read when asked, not stored)',
    tools: ['health'],
    needs: (s) =>
      s.health === false
        ? need(
            'unavailable',
            'not in this version on Android; only today’s and yesterday’s steps, from the step counter',
          )
        : null,
  },
  {
    says:
      'smart home through the user’s own Home Assistant box (no cloud): say device states, ' +
      'switch lights and heating, set values, run scenes',
    tools: ['smart_home'],
    needs: (s) =>
      s.smartHome
        ? null
        : need('setting', 'off until set up in Settings → Connections → Smart home'),
  },
  {
    says: 'read, search and draft mail in the user’s own mailbox (nothing sent unasked)',
    ios: false,
    tools: ['mailbox'],
    needs: (s) =>
      s.mail ? null : need('setting', 'off until set up in Settings → Connections → Mail'),
  },
  {
    says: 'add a photographed receipt to a spreadsheet the user names, after a card',
    tools: ['receipt_rows'],
  },
  {
    says: 'exact sums, unit conversions, dates, time zones, public holidays, sun and moon, and exact work with a few lines of code',
    tools: ['calculate', 'convert', 'date', 'time_in', 'holidays', 'sun_moon', 'run_js'],
  },
  {
    says:
      'translate text, interpret a spoken conversation both ways, and subtitle what the ' +
      'phone is playing',
    // An iPhone gives no app the sound of another app.
    ios: 'translate text, and interpret a spoken conversation both ways',
    tools: ['translate', 'interpreter'],
  },
  {
    says:
      'say where the user is, the nearest town or city, where they were and where they ' +
      'parked, name places, and the weather forecast',
    tools: ['location', 'name_place', 'weather'],
    needs: (s) => {
      const what = [
        s.locationMemory ? null : 'location memory is off',
        s.online ? null : 'the weather needs Online lookup, which is off',
      ]
        .filter(Boolean)
        .join('; ');
      return what ? need('setting', what) : null;
    },
  },
  {
    says: 'look things up online and research a topic into a report with sources, in the background (the same on Wi-Fi and mobile data; the Tasks button shows progress); trending, US weather alerts, earthquakes; places and their opening hours',
    tools: ['research', 'trending', 'alerts', 'places'],
    needs: (s) =>
      s.online ? null : need('setting', 'Online lookup is off; it can be switched on by asking'),
  },
  {
    says:
      'say what any of your settings does and its value now, change it when asked, start ' +
      'a new chat, explain yourself, say your own version, whether the app is up to date ' +
      'and the memory and storage you use, and say what you did for the user earlier from ' +
      'your own record (Memory → Activity)',
    tools: ['app_setting', 'new_chat', 'help', 'feedback', 'activity'],
  },
];

/** The lines of CAN_DO for this platform, each with what it still needs. */
export function abilityLines(s: GuideState): string[] {
  const out: string[] = [];
  for (const a of CAN_DO) {
    if (s.os === 'ios' && a.ios === false) continue;
    const says = s.os === 'ios' && typeof a.ios === 'string' ? a.ios : a.says;
    const needs = a.needs?.(s);
    // A download comes first: said after the ability it was left out of the answer (bench).
    const line = needs
      ? needs.kind === 'download'
        ? `${needs.what}: ${says}`
        : `${says} (${needs.what})`
      : says;
    out.push(a.detail ? `${line}. ${a.detail}` : line);
  }
  return out;
}

/**
 * The capability of every tool on this platform now, from CAN_DO (one line holds each tool) and
 * the state read at runtime: the one place that says whether "can you …?" is a yes, a yes after
 * a download, permission or switch, or a no here. A new tool is listed once in CAN_DO and
 * appears in the guide and here; a test fails for any tool without a line.
 */
export function capability(tool: string, s: GuideState): Capability | null {
  const a = CAN_DO.find((x) => x.tools.includes(tool));
  if (!a) return null;
  if (s.os === 'ios' && a.ios === false)
    return { tool, state: 'unavailable', says: a.says, what: 'not on the iPhone app' };
  const says = s.os === 'ios' && typeof a.ios === 'string' ? a.ios : a.says;
  const n = a.needs?.(s);
  return n ? { tool, state: n.kind, says, what: n.what } : { tool, state: 'ready', says };
}

/**
 * What an answer about the app left out: for each ability that waits on a download, its offer when
 * the answer speaks of it (shares a long word with the ability's line or tool names) and does not
 * mention a download. Read from CAN_DO and the state, so a new tool with a need is covered.
 */
export function needNotes(answer: string, s: GuideState): string[] {
  // Said already ("downloaded files" is not saying it).
  if (
    /one-time|(needs?|after|first|before)\b.{0,20}\bdownload|\bdownload (it|first|the)/i.test(
      answer,
    )
  )
    return [];
  const have = answer.toLowerCase();
  const out: string[] = [];
  for (const a of CAN_DO) {
    const n = s.os === 'ios' && a.ios === false ? null : a.needs?.(s);
    if (!n || n.kind !== 'download' || !n.offer) continue;
    const words = `${a.says} ${a.tools.join(' ').replace(/_/g, ' ')}`
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length >= 6);
    if (words.some((w) => have.includes(w.slice(0, 6)))) out.push(n.offer);
  }
  return out;
}

/** What the iPhone app leaves out, said so the model doesn't offer it. */
const IOS_LIMITS =
  'This is the iPhone app: the live camera sees only while the app is open and records ' +
  'nothing, no listening in the background, no routines, ' +
  'alarms or timers, no photo editing and no picture drawing.';

const onOff = (b: boolean) => (b ? 'on' : 'off');

/** What a question about the app is about (the help tool's choice): each brings its part. */
export const GUIDE_TOPICS = ['abilities', 'controls', 'settings', 'both'] as const;
export type GuideTopic = (typeof GUIDE_TOPICS)[number];

/**
 * The part of the answer prompt for a question about the app itself; never in the prompt
 * otherwise. The model answers from it in its own words; a follow-up ("what more can you do?")
 * gets it again with the chat so far, so the answer carries on instead of starting over.
 * [topic]: the model's choice of what the question is about, so only that part is read (each
 * token delays the first word on a phone): what it can do, its buttons and screens, or its
 * settings ([settings]: every setting with its value now, from the settings registry,
 * app-settings.ts settingsGuide); both of the first two when it didn't say.
 */
export function aboutAppPart(s: GuideState, topic: GuideTopic = 'both', settings = ''): string {
  const ios = s.os === 'ios';
  const controls = CONTROLS.filter((c) => c.says && !(ios && c.androidOnly)).map((c) =>
    ios && c.ios ? `- ${c.ios}` : `- ${c.says}${c.detail ? ` ${c.detail}` : ''}`,
  );
  const memory = MEMORY_TABS.map((t) => `${t.label} (${t.says})`).join(', ');
  const state = [
    `Online lookup ${onOff(s.online)}`,
    ...(ios ? [] : [`Listen ${onOff(s.listening)}`]),
    `live camera ${onOff(s.liveCamera)}`,
    `spoken answers ${onOff(s.speakAnswers)}`,
  ].join(', ');
  const screens = `Chat screen:
${controls.join('\n')}
Memory screen pages: ${memory}.
Settings parts: ${Object.values(SECTION_NAMES).join(', ')}. About Sidekick (in Settings): what's new, privacy policy, licences, send feedback.
`;
  const abilities = `You can:
${abilityLines(s)
  .map((l) => `- ${l}`)
  .join('\n')}
`;
  const settingsPart = `Your settings and their values now (More, top right, then Settings):
${settings}
You can change any of them when asked; a change that records, sends or deletes more asks the user to approve first. Asked how one is set (how long something is kept), say its value now first.
`;
  const body =
    topic === 'settings'
      ? settingsPart
      : `${topic === 'abilities' ? '' : screens}${topic === 'controls' ? '' : abilities}`;
  return `About this app (you are Sidekick; this is how you really work, for questions about yourself):
It runs on the phone; nothing is sent anywhere unless Online lookup or a connection is switched on.
${body}Now: ${state}.${ios ? `\n${IOS_LIMITS}` : ''}
Answer the question about the app from this only, briefly, in plain words for someone who is not technical, and say where to tap. Asked what you can do, give a few things that fit, not the whole list; if this chat already gave some, go on with others. Asked if you can do something: yes if listed; if it needs a download or switch, say yes, what it needs, and offer to do it. Asked which setting to change, name it, say what it is now and offer to change it. If it isn't covered here, say you don't know rather than guess a menu.
`;
}

/** What the model is told when the user gives feedback about the app: the truth, no promises. */
export function feedbackPart(sendable: boolean): string {
  return `The user is giving feedback about this app (you are Sidekick). The facts: nothing about it is saved or sent, you cannot change how you work, and you cannot pass it on.${
    sendable
      ? ' The user can send it to the makers themselves: Settings → About Sidekick → Send feedback.'
      : ''
  } Reply in one or two plain sentences: acknowledge what they said and say these facts. Promise nothing and do not say you will do, note, remember or look into anything.
`;
}

/** The pages show_saved offers are Memory tabs (a check for the test and the tool). */
export const SHOWN_PAGES: readonly string[] = MEMORY_PAGES;
