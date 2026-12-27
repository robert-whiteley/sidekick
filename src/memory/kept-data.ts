/**
 * Everything Sidekick keeps, and where it goes in "Export everything". Each table, each entry of
 * the small settings store, each keystore entry and each folder is either exported or on a short
 * list with the reason it is not. __tests__/kept-data-test.ts reads the code for every one of them
 * and fails for a new one that is in neither list; it also checks that "Delete everything" empties
 * them all. Pure: the export itself is export-json.ts, the delete is store.ts and data-export.ts.
 */

type TableExport = {
  /** Its name in memory.json. */
  as: string;
  orderBy: string;
  /** Columns left out, each with the reason. */
  omit?: Record<string, string>;
  /**
   * The columns of the plain zip that "Back up to Google Drive" uploads when no passphrase is set.
   * That file is not encrypted and leaves the phone, so it holds only these; a table without them
   * is not in it (where the phone was, the places, the messages waiting).
   */
  drive?: string[];
};

const DONE_MARK = 'an internal mark: which step has read the row';

export const EXPORTED_TABLES: Record<string, TableExport> = {
  activity: {
    as: 'activity',
    orderBy: 'at',
    drive: ['at', 'tool', 'kind', 'app', 'item', 'status', 'note', 'by'],
  },
  frame_meta: {
    as: 'frames',
    orderBy: 'moment_id',
    drive: [
      'moment_id',
      'src',
      'lens',
      'w',
      'h',
      'sharp',
      'dark',
      'motion',
      'ocr_text',
      'caption',
      'scene_id',
      'video_source',
      'video_ms',
    ],
  },
  scenes: {
    as: 'scenes',
    orderBy: 'start_at',
    drive: [
      'id',
      'start_at',
      'end_at',
      'place',
      'lat',
      'lon',
      'key_moment_id',
      'n_frames',
      'caption',
      'kind',
    ],
  },
  video_sources: {
    as: 'videos',
    orderBy: 'id',
    drive: [
      'id',
      'kind',
      'url',
      'title',
      'channel',
      'duration_ms',
      'ingested_at',
      'captions',
      'state',
    ],
  },
  video_segments: {
    as: 'videoSegments',
    orderBy: 'source_id, t_start_ms',
    drive: ['moment_id', 'source_id', 't_start_ms', 't_end_ms'],
  },
  moments: {
    as: 'moments',
    orderBy: 'at',
    omit: {
      embedded: DONE_MARK,
      image_embedded: DONE_MARK,
      facts_scanned: DONE_MARK,
      followups_scanned: DONE_MARK,
    },
    drive: ['id', 'kind', 'at', 'text', 'speaker_id', 'photo_path'],
  },
  moment_people: { as: 'momentPeople', orderBy: 'moment_id, speaker_id' },
  photo_descriptions: { as: 'photoDescriptions', orderBy: 'moment_id' },
  speakers: {
    as: 'people',
    orderBy: 'id',
    omit: {
      centroid:
        'the voice as numbers, which can recognise a person: it stays in the encrypted backup and out of a file anyone can read',
    },
    drive: ['id', 'name', 'is_owner', 'consented_at', 'label_no', 'description', 'notes'],
  },
  facts: { as: 'facts', orderBy: 'id', drive: ['id', 'text', 'status', 'at', 'speaker_id'] },
  followups: {
    as: 'followups',
    orderBy: 'id',
    drive: [
      'id',
      'kind',
      'title',
      'due_at',
      'all_day',
      'when_text',
      'status',
      'created_at',
      'person_id',
    ],
  },
  named_places: { as: 'namedPlaces', orderBy: 'name' },
  location_track: { as: 'locationTrack', orderBy: 'at' },
  outbox: { as: 'waitingToSend', orderBy: 'created_at' },
};

export const TABLES_NOT_EXPORTED: Record<string, string> = {
  contacts: 'a copy of the phone’s own contacts, which stay in the Contacts app',
  gallery: 'an index of photos that stay where they are in the phone’s own folders',
  google_task_links: 'which Google task a to-do is matched with: ids only, the to-dos are exported',
  meta: 'internal marks: which model made the search vectors, when a source was last read',
  moments_fts: 'the search index of the memories, made from them',
  gallery_fts: 'the search index of the photo index',
  moments_vec: 'the memories as numbers for search, made from them',
  photos_vec: 'the photos as numbers for search, made from them',
  gallery_vec: 'the photo index as numbers for search',
  frames_vec2: 'the camera frames as numbers for search, made from them',
};

/** Entries of the small settings store in the export, with their names in memory.json. */
export const EXPORTED_KV: Record<string, string> = {
  'settings.v1': 'settings',
  'routines.v1': 'routines',
  'focus.watches.v1': 'cameraWatches',
  'integrations.v1': 'connections',
  'chat.state.v1': 'chatSummary',
  'chat.start.v1': 'chatStartedAt',
  'storage.stillsKeepDays.v1': 'keepStillsDays',
  'storage.thumbsKeepDays.v1': 'keepSmallPicturesDays',
  'captions.size': 'captionSize',
  'captions.contrast': 'captionContrast',
  'model.choice.v1': 'modelChoice',
  'ask.waiting.v1': 'questionsWaiting',
  'ask.draft.v1': 'wordsNotSent',
  'online-queue.v1': 'waitingForInternet',
  'tasks.v1': 'tasks',
  'app.shown.v1': 'notesShownInChat',
  'steps.samples.v1': 'stepCounts',
  'place-naming.asked': 'placesAskedToName',
};

const MEASURED = 'measured on this phone, about the phone and not the person';
const SEEN = 'a notice or first-run step already shown';
const THIS_PHONE = 'a part of this phone that was picked';

export const KV_NOT_EXPORTED: Record<string, string> = {
  'audio.input': THIS_PHONE,
  'audio.output': THIS_PHONE,
  'camera.source': THIS_PHONE,
  'model.chat.v1': 'which downloaded model is in use',
  'model.failed.v1': 'which downloaded model did not start',
  'downloads.wrongFiles': 'which model downloads arrived broken',
  'storage.samples.v1': MEASURED,
  'storage.filmed.v1': MEASURED,
  'app.memory.days': MEASURED,
  'llm.backend.v1': MEASURED,
  'llm.backend.v2': MEASURED,
  'llm.checkPromptsRead': MEASURED,
  'task-timings.v1': MEASURED,
  'task-timings.v2': MEASURED,
  'onboarding.speed.v1': MEASURED,
  'currency.rates.v1': 'the day’s public exchange rates',
  'weather.cache.v1': 'the last forecast, fetched again when needed',
  'routines.events.v1': 'a copy of calendar events, which stay in the Calendar app',
  'packs.queue.v1': 'language packs waiting to download',
  'packs.offered.v1': SEEN,
  'packs.sighting.v1': 'the country the phone network named a moment ago',
  'packs.auto.v1': 'language packs fetched by themselves',
  'assistant.system': 'Sidekick’s own instructions to its model, for the background service',
  'assist.last': 'the screen handed over by the last assistant gesture, gone once it is read',
  'catchup.last.v1': 'where "catch me up" ended last time',
  recentView: 'the camera’s last few pictures, kept a short time for a follow-up question',
  'shared-recordings.v1': 'recordings being read now; what they say goes to memory',
  'context.last.v1': 'whether hearing or seeing was on last',
  'listen.active': 'whether Listen is on now',
  'online-queue.net': 'whether the phone was online a moment ago',
  'language.speechNoticed': SEEN,
  'listen.intro.v1': SEEN,
  'voice.intro.v1': SEEN,
  'live.intro.v1': SEEN,
  'settings.privacyDefaults.v1': SEEN,
  'settings.helpHint.v1': SEEN,
  'onboarding.intro.v1': SEEN,
  'onboarding.picker.v1': SEEN,
  'onboarding.assistantOffer.v1': SEEN,
  'whatsNew.lastSeenVersion': SEEN,
  'telephony.assistantCard.v1': SEEN,
  'driveBackup.fileId': 'the id of a backup file in Google Drive',
  'driveBackup.fileId.1': 'the id of a backup file in Google Drive',
  'driveBackup.nextSlot': 'which backup file in Google Drive is written next',
};

/** Entries made one per item ("video-saved.<id>"): that a video's words are in memory already. */
export const KV_PREFIXES_NOT_EXPORTED: Record<string, string> = {
  'video-saved.': 'a mark that a video’s words are in memory already; the words are exported',
};

/** Keystore entries: secrets, never exported. */
export const SECRETS: Record<string, string> = {
  'sidekick.db.key': 'the key of the encrypted memory',
  'sidekick.home-assistant': 'the smart-home address and access token',
  'sidekick.mail': 'the mailbox sign-in',
  'sidekick.backup.passphrase': 'the backup passphrase',
};

/** What the Android side keeps in its own preferences and the export has, with its name there. */
export const NATIVE_PREFS_EXPORTED: Record<string, string> = {
  'notifications.blocked': 'notificationAppsNotRead',
};

/** The rest of what the Android side keeps in its own preferences. */
export const NATIVE_PREFS_NOT_EXPORTED: Record<string, string> = {
  'listen.active': 'whether Listen is on now',
  'camera.wanted': 'whether the live camera is on now',
  'listen.wakePhrase': 'a copy of the setting',
  'listen.wakeKeywords': 'made from the wake phrase setting',
  'listen.recordAmbient': 'a copy of the setting',
  'listen.commandsOnly': 'a copy of the setting',
  'listen.jsAnswers': 'an internal switch',
  'listen.ownerVoice.enc': 'the owner’s voice as numbers, encrypted for this phone only',
  'listen.learnedVoice.enc': 'the owner’s voice as numbers, encrypted for this phone only',
  'notifications.capture': 'a copy of the setting',
  'notifications.seen': 'which apps have shown a notification, to list them in Settings',
  'calls.announce': 'a copy of the setting',
  'calls.announce.said': 'the words a call is announced with, made from the settings',
  'calls.announce.unknown': 'the words a call is announced with, made from the settings',
  'calls.announce.lang': 'a copy of the setting',
  'voice.choice': MEASURED,
  'voice.measuredMs': MEASURED,
  'voice.override': 'a copy of the setting',
  'voice.language': 'a copy of the setting',
  'keyboard.draft': 'dictated words on their way into another app, gone once typed',
  'assist.last': 'the screen handed over by the last assistant gesture, gone once it is read',
  'screen.consent': 'a copy of the setting',
  'screen.memory': 'a copy of the setting',
  'screen.excluded': 'a copy of the setting',
  'screen.pausedUntil': 'until when reading the screen is paused',
  'llm.lastCandidates': MEASURED,
  'mic.usedAt.v1': 'when the microphone was last used, to have speech ready sooner',
  titles: 'the names of the model files this app is downloading',
  config: 'what waits for the internet, as the phone’s job scheduler needs it',
  sent: 'whether the phone was online a moment ago',
  pendingWakeAt: 'when the phone last woke the app for the network',
  plan: 'the routines as the phone’s alarm clock needs them; the routines are exported',
};

/** Folders of the app copied beside memory.zip, by the name they get in the export. */
export const EXPORTED_FOLDERS: Record<string, string> = {
  video: 'camera/video',
  stills: 'camera/stills',
  frames: 'camera/frames',
  thumbs: 'camera/thumbs',
  audio: 'data/audio',
  edits: 'edits',
  sheets: 'sheets',
};

/**
 * Where an iPhone keeps things outside the app's own folder (Files.root), which the native wipe empties
 * whole. "Delete everything" removes each of these by name (data-export.ts), so a new one goes here.
 */
export const IPHONE_FOLDERS_OUTSIDE: Record<string, 'support' | 'documents'> = {
  camera: 'support',
  sheets: 'documents',
};

export const FOLDERS_NOT_EXPORTED: Record<string, string> = {
  data: 'the parts of it are listed one by one; the memory itself is memory.json',
  'data/photos': 'in memory.zip, under photos',
  'data/pictures': 'in memory.zip, under photos',
  'data/recordings': 'recordings being read now; what they say goes to memory',
  'data/recent-view': 'the camera’s last few pictures, kept a short time',
  'data/search-tmp': 'pictures being indexed now',
  'data/found': 'small copies of photos that stay in the phone’s own folders',
  'data/notifications.jsonl': 'lines on their way into memory',
  'data/screen.jsonl': 'lines on their way into memory',
  'data/frames.jsonl': 'lines on their way into memory',
  camera: 'the parts of it are listed one by one',
  'camera/pending': 'pictures on their way into memory',
  exports: 'an export or backup being made',
  'backup-work': 'a backup being made',
  models: 'the AI models, which download again',
};

/** An address the person typed, without a name, password or key that may be in it. */
export function addressWithoutSecrets(url: string): string {
  return url.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/?#]*@/i, '$1').replace(/[?#].*$/s, '');
}
