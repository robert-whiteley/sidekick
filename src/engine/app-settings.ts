/**
 * The app_setting tool: reads and changes any setting in the registry (settings-registry.ts) by
 * voice or chat, without opening Settings. The model picks the setting and what to do
 * (tools-logic.ts); the plan (pure) says what changes and how risky it is:
 * - normal: saved at once, with Undo on a card under the reply;
 * - critical: a card with the consequence and an Approve button that works after a short delay
 *   and expires (never by voice);
 * - destructive: the delete confirmation sheet (delete-confirm.ts), DELETE typed to enable it.
 * Every change runs the same work the Settings screen does (permissions, listening, retention).
 */
import { pushCallerName } from './caller-name';
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { deleteAllData, exportAllData } from './data-export';
import { deleteLines, type DeleteWhat } from './delete-plans';
import { requestDelete } from './delete-confirm';
import { recommended } from './device-profile';
import { listInputs, listOutputs, setAudioOverride, setCamera } from './devices';
import { backupBlocked, backupNow } from './drive-backup-schedule';
import { allowExactReminders } from './followup-notify';
import { interpretLanguage } from './interpreter-logic';
import { applySpeechModel } from './language';
import { configureListening, wakeLine } from './listen';
import { resetBackendChoice, unloadLlm } from './llm';
import { availableModels, type ChatChoice } from './model-catalog';
import { chatChoice, setChatChoice } from './model-updates';
import { requestAccess } from './access';
import { bySidekick } from './activity';
import { APPROVE_ARM_MS, APPROVE_EXPIRES_MS, notices } from './notices';
import {
  addPausePlaceHere,
  askLocationPermission,
  pushPauseRules,
  removePausePlace,
} from './places';
import {
  deleteRoutine,
  listRoutines,
  openExactRoutineSettings,
  updateRoutine,
} from './routines-store';
import { ONLINE_ONCE_OFFER } from './online-queue-logic';
import { pendingRequests } from './pending-request';
import { grantOnlineOnce } from './online-access';
import { DEFAULTS, getSettings, onSettingsChange, updateSettings } from './settings';
import {
  approvalLine,
  asksToTurnOff,
  changeRisk,
  type Choice,
  ASK_HOW_MUCH,
  ASK_ON_OFF,
  describeLine,
  type RegistryCtx,
  SECTION_HREF,
  SECTION_NAMES,
  sectionDefs,
  settingById,
  SETTING_GROUPS,
  type SettingDef,
  type SettingPlan,
  type SettingValue,
  deleteElsewhere,
  ELSEWHERE,
  planSetting,
  readValue,
  settingOp,
  SWITCH_OF,
  writePatch,
  formatValue,
  REGISTRY,
  type SectionId,
} from './settings-registry';
import { switchOfTime } from './time-setting-logic';
import type { KeepKind } from './storage';
import {
  diskSpace,
  keepEstimates,
  keepPeriods,
  setStillsKeepDays,
  setThumbsKeepDays,
  smallPicturesKeepDays,
  stillsKeepDays,
} from './storage-monitor';
import { connectGoogleResult, forgetGoogle } from '@/integrations/google';
import {
  addPhotoFolder,
  chooseMorePhotos,
  PHOTO_FOLDERS,
  removePhotoFolder,
  removePhotoIndex,
  setPhotoSearch,
} from '@/memory/gallery';
import { clearTrack } from '@/memory/places-store';
import { isOn, onPrefsChange, setSwitch } from '@/integrations/prefs';
import { applyRetention, deleteRange, forgetOwnerVoice } from '@/memory/store';
import {
  clearContacts,
  deleteSource,
  fileLabel,
  folderLabel,
  openNotificationAccess,
  notificationAccessGranted,
  PICK_START,
  pickFiles,
  pickFolder,
  removeFolder,
  removePickedFile,
  requestCalendar,
  requestContacts,
  setNotificationCapture,
  stopFolders,
  syncNow,
} from '@/memory/sources';
import { deletePictureModel } from './picture';
import { normaliseFeedUrl, MAX_FEEDS } from '@/web/news-logic';
import { installedNoteApps } from '@/integrations/note-apps';
import { normaliseSearxUrl } from '@/web/lookup-logic';

const ctx = (): RegistryCtx => ({ s: getSettings(), rec: recommended(), defaults: DEFAULTS });
const iphone = () => Platform.OS === 'ios';

// --- Values kept outside Settings ---

/** The choices a runtime setting offers on this phone now (models, devices). */
function runtimeChoices(d: SettingDef): Choice[] | undefined {
  const safe = <T>(f: () => T, fallback: T): T => {
    try {
      return f();
    } catch {
      return fallback;
    }
  };
  const usable = (l: { key: string; name: string; available: boolean }[]) =>
    l.filter((x) => x.available).map((x) => ({ value: x.key, label: x.name }));
  switch (d.id) {
    case 'ai_model':
      return [
        { value: 'recommended', label: 'Recommended' },
        ...availableModels(SidekickNative.getDeviceInfo()).map((m) => ({
          value: m.id,
          label: m.label,
        })),
      ];
    case 'camera_device':
      return usable(safe(() => listInputs().cameras, []));
    case 'microphone':
      return usable(safe(() => listInputs().mics, []));
    case 'sound_output':
      return usable(safe(listOutputs, []));
    case 'notes_app':
      // Sidekick, and the notes apps installed now (note-apps.ts).
      return [
        ...(d.choices ?? []),
        ...safe(installedNoteApps, []).map((a) => ({ value: a.pkg, label: a.label })),
      ];
    default:
      return d.choices;
  }
}

function currentValue(d: SettingDef): SettingValue {
  const c = ctx();
  if (d.store === 'prefs') {
    const w = SWITCH_OF[d.id];
    return w ? isOn(w.integration, w.sw) : null;
  }
  if (d.store === 'settings') return readValue(d, c);
  const active = (l: { key: string; active: boolean; available: boolean }[]) =>
    l.find((x) => x.active && x.available)?.key ?? null;
  switch (d.id) {
    case 'pause_places':
      return c.s.pausePlaces.map((p) => p.name);
    case 'news_feeds':
      return c.s.newsFeeds;
    case 'folders':
      return c.s.folderUris.map(folderLabel);
    case 'photo_folders':
      return c.s.photoFolderUris.map(folderLabel);
    case 'picked_files':
      return c.s.fileUris.map(fileLabel);
    case 'interpreter_languages':
      return (c.s.interpreterLanguages ?? []).map((x) => interpretLanguage(x)?.name ?? x);
    case 'routines':
      return listRoutines().map((r) => `${r.action}${r.paused ? ' (paused)' : ''}`);
    case 'keep_stills':
      return stillsKeepDays() ?? keepPeriods(diskSpace().total).stillsKeepDays;
    case 'keep_thumbs':
      return smallPicturesKeepDays();
    case 'ai_model':
      return chatChoice();
    case 'camera_device':
      return active(listInputs().cameras);
    case 'microphone':
      return active(listInputs().mics);
    case 'sound_output':
      return active(listOutputs());
    default:
      return null;
  }
}

// --- Saving a change, with the same work the screens do ---

/** Saves [next] for [d]; returns why not when it couldn't (a permission refused). */
function apply(d: SettingDef, next: SettingValue, item?: string): Promise<string | null> {
  // Recorded as Sidekick's change (activity.ts); the same change made in Settings is the user's.
  return bySidekick(
    d.name,
    item ?? (d.type === 'action' ? 'Done when asked.' : `Set to ${formatValue(d, next)}.`),
    () => applyNow(d, next, item),
    (why) => why === null,
  );
}

async function applyNow(d: SettingDef, next: SettingValue, item?: string): Promise<string | null> {
  if (d.store === 'prefs') {
    const w = SWITCH_OF[d.id];
    if (!w) return null;
    if (next && w.google) {
      const r = await connectGoogleResult(w.google as Parameters<typeof connectGoogleResult>[0]);
      return r.ok ? null : r.why;
    }
    setSwitch(w.integration, w.sw, next === true);
    if (!next && w.google) await forgetGoogle(w.google as Parameters<typeof forgetGoogle>[0]);
    return null;
  }
  if (d.store === 'settings') return applySettings(d, next);
  return applyRuntime(d, next, item);
}

/** Photo search on or off, as on Settings → Phone search (off deletes the photo index). */
async function applyPhotos(on: boolean): Promise<string | null> {
  if (!on) {
    await setPhotoSearch(false);
    return null;
  }
  if (!iphone()) {
    // No Photos permission on Android: the camera folder in the system picker.
    await setPhotoSearch(true);
    await addPhotoFolder(PHOTO_FOLDERS.camera);
    return null;
  }
  return (await setPhotoSearch(true)) === 'none' ? 'Photos permission was not given.' : null;
}

async function applySettings(d: SettingDef, next: SettingValue): Promise<string | null> {
  if (d.effect === 'photos') return applyPhotos(next === true);
  if (d.effect === 'folders' && !next) {
    // Everything read from folders and files is deleted and the picks forgotten.
    await stopFolders();
    return null;
  }
  // Checks before saving, as on the screens.
  switch (d.effect) {
    case 'appLock': {
      const r = await LocalAuthentication.authenticateAsync({
        promptMessage: next ? 'Turn on app lock' : 'Turn off app lock',
      });
      if (!r.success) return 'App lock wasn’t changed (the phone didn’t confirm it was you).';
      break;
    }
    case 'contacts':
      if (next && !(await requestContacts())) return 'Contacts permission was not given.';
      break;
    case 'calendar':
      if (next && !(await requestCalendar())) return 'Calendar permission was not given.';
      break;
    case 'location':
      if (next && !(await askLocationPermission().catch(() => false)))
        return 'Location permission was not given.';
      break;
    case 'phoneCalls': {
      if (!next) break;
      const { phoneCanAnswerByVoice, requestCallVoice } = await import('./call-voice');
      if (!phoneCanAnswerByVoice())
        return 'This phone can’t answer calls for an app (it needs Android 9 or later).';
      if (!(await requestCallVoice())) return 'The phone permission was not given.';
      break;
    }
    case 'wakeWord': {
      const p = String(next).trim();
      if (!p || wakeLine(p).phrase.toLowerCase() !== p.toLowerCase())
        return `“${p}” can’t be a wake word (unsupported letters).`;
      break;
    }
  }
  if (d.id === 'searxng_server' && next && normaliseSearxUrl(String(next)) === null)
    return 'That isn’t a search server address Sidekick can use (it needs https).';
  updateSettings(writePatch(d, next, ctx()));
  switch (d.effect) {
    case 'listening':
      configureListening();
      break;
    case 'pauseRules':
      pushPauseRules();
      break;
    case 'retention':
      await applyRetention();
      break;
    case 'speechModel':
      void applySpeechModel();
      break;
    case 'wakeWord':
      configureListening();
      break;
    case 'contacts':
      if (next) void syncNow('contacts').catch(() => {});
      else await clearContacts();
      break;
    case 'calendar':
      if (next) void syncNow('calendar').catch(() => {});
      break;
    case 'callerName':
      pushCallerName();
      if (next && !notificationAccessGranted()) openNotificationAccess();
      break;
    case 'notifications':
      setNotificationCapture(next === true);
      if (next && !notificationAccessGranted()) openNotificationAccess();
      break;
    case 'folders':
      if (next && !getSettings().folderUris.length)
        void pickFolder().then((uri) => (uri ? syncNow('folders') : 0));
      break;
  }
  return null;
}

async function applyRuntime(
  d: SettingDef,
  next: SettingValue,
  item?: string,
): Promise<string | null> {
  const s = getSettings();
  const removing = (prev: SettingValue) =>
    Array.isArray(next) && Array.isArray(prev) && next.length < prev.length;
  switch (d.id) {
    case 'pause_places': {
      if (removing(currentValue(d))) {
        const p = s.pausePlaces.find((x) => x.name === item);
        if (p) removePausePlace(p.id);
        return null;
      }
      return addPausePlaceHere(item ?? '')
        ? null
        : 'Location unknown. Allow location for Sidekick, start listening, then try again.';
    }
    case 'news_feeds': {
      if (removing(s.newsFeeds)) {
        updateSettings({ newsFeeds: s.newsFeeds.filter((x) => x !== item) });
        return null;
      }
      const url = normaliseFeedUrl(item ?? '');
      if (!url) return 'That isn’t a feed address Sidekick can use (it needs https).';
      if (s.newsFeeds.length >= MAX_FEEDS) return `Up to ${MAX_FEEDS} feeds.`;
      updateSettings({ newsFeeds: [...s.newsFeeds, url] });
      return null;
    }
    case 'folders': {
      if (removing(currentValue(d))) {
        const uri = s.folderUris.find((u) => folderLabel(u) === item);
        if (uri) await removeFolder(uri);
        return null;
      }
      const uri = await pickFolder();
      if (uri) void syncNow('folders').catch(() => {});
      return null;
    }
    case 'photo_folders': {
      if (removing(currentValue(d))) {
        const uri = s.photoFolderUris.find((u) => folderLabel(u) === item);
        if (uri) await removePhotoFolder(uri);
        return null;
      }
      await addPhotoFolder();
      return null;
    }
    case 'picked_files': {
      if (removing(currentValue(d))) {
        const uri = s.fileUris.find((u) => fileLabel(u) === item);
        if (uri) await removePickedFile(uri);
        return null;
      }
      if (!s.sourceFolders) updateSettings({ sourceFolders: true });
      await pickFiles(PICK_START.downloads);
      return null;
    }
    case 'interpreter_languages': {
      const keep = (s.interpreterLanguages ?? []).filter(
        (x) => (interpretLanguage(x)?.name ?? x) !== item,
      );
      updateSettings({ interpreterLanguages: keep });
      return null;
    }
    case 'routines': {
      const r = listRoutines().find((x) => `${x.action}${x.paused ? ' (paused)' : ''}` === item);
      if (r) deleteRoutine(r.id);
      return null;
    }
    case 'keep_stills':
      setStillsKeepDays(typeof next === 'number' ? next : null);
      return null;
    case 'keep_thumbs':
      setThumbsKeepDays(typeof next === 'number' ? next : null);
      return null;
    case 'ai_model':
      setChatChoice(String(next) as ChatChoice);
      return null;
    case 'camera_device':
      setCamera(next === null ? null : String(next));
      return null;
    case 'microphone':
    case 'sound_output':
      setAudioOverride(
        d.id === 'microphone' ? 'input' : 'output',
        next === null ? null : String(next),
      );
      return null;
    default:
      return runAction(d, next);
  }
}

async function runAction(d: SettingDef, value: SettingValue): Promise<string | null> {
  switch (d.id) {
    case 'export_data': {
      const r = await exportAllData().catch(() => null);
      return r ? null : 'The export didn’t finish.';
    }
    case 'back_up_now':
      return (await backupBlocked()) ?? ((await backupNow()) ? null : 'The backup failed.');
    case 'measure_ai_chip':
      resetBackendChoice();
      await unloadLlm();
      return null;
    case 'calendar_access':
    case 'contacts_access':
    case 'contacts_write_access':
    case 'photos_access':
    case 'location_access':
    case 'phone_calls_access':
    case 'alerts_access':
    case 'notification_access': {
      const access = (
        {
          calendar_access: 'calendar',
          contacts_access: 'contacts',
          contacts_write_access: 'contactsWrite',
          photos_access: 'photos',
          location_access: 'location',
          phone_calls_access: 'phoneCalls',
          alerts_access: 'alerts',
        } as const
      )[d.id as 'calendar_access'];
      const r = await requestAccess(access ?? 'notifications');
      return r === false ? `${d.name} was not given.` : null;
    }
    case 'reminders_access': {
      const r = await requestAccess('reminders');
      return r === false ? `${d.name} was not given.` : null;
    }
    case 'backup': {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('expo-router').router.push('/settings/backup');
      return null;
    }
    case 'mail_connection': {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('expo-router').router.push('/settings/connections/mail');
      return null;
    }
    case 'smart_home_connection': {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('expo-router').router.push('/settings/connections/smart-home');
      return null;
    }
    case 'phone_assistant':
      return SidekickNative.openAssistantSettings() ? null : 'Couldn’t open the phone’s settings.';
    case 'voice_typing_keyboard':
      return SidekickNative.openKeyboardSettings?.()
        ? null
        : 'Couldn’t open the phone’s keyboard settings.';
    case 'quick_settings_tile':
      return SidekickNative.requestAddTile()
        ? null
        : 'Pull down Quick Settings, tap the pencil and drag "Ask Sidekick" in.';
    case 'home_screen_widget':
      return SidekickNative.requestAddWidget()
        ? null
        : 'Long-press the home screen, tap Widgets and pick Sidekick.';
    case 'exact_times':
      openExactRoutineSettings();
      void allowExactReminders().catch(() => {});
      return null;
    case 'download_picture_model': {
      // The model's licence must be read and agreed to on its page.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('expo-router').router.push('/settings/pictures');
      return null;
    }
    case 'delete_last_hour':
      await deleteRange(Date.now() - 3600_000, Date.now() + 60_000);
      return null;
    case 'delete_today': {
      const d0 = new Date();
      d0.setHours(0, 0, 0, 0);
      await deleteRange(d0.getTime(), Date.now() + 60_000);
      return null;
    }
    case 'delete_source':
      await deleteSource(String(value) as Parameters<typeof deleteSource>[0]);
      return null;
    case 'delete_everything':
      await deleteAllData();
      return null;
    case 'delete_picture_model':
      await deletePictureModel();
      return null;
    case 'delete_location_history':
      await clearTrack();
      return null;
    case 'forget_my_voice':
      await forgetOwnerVoice();
      return null;
    case 'choose_allowed_photos':
      if (!iphone()) return 'On Android, add photo folders instead.';
      await chooseMorePhotos();
      return null;
    case 'remove_photo_index':
      await removePhotoIndex();
      return null;
    default:
      return null;
  }
}

// --- Cards ---

/** How long a quiet change's status line stays. */
const QUIET_FADE_MS = 10_000;

let seq = 0;
const cardKey = (id: string) => `setting:${id}:${Date.now()}:${seq++}`;

/** After a change that couldn't be made from a card, say why in the chat. */
const report = (key: string, why: string | null, done: string) =>
  notices.post({
    key: `${key}:${why ? 'failed' : 'done'}`,
    kind: 'info',
    text: why ?? done,
    fadeMs: 10_000,
  });

function postUndo(
  d: SettingDef,
  plan: Extract<SettingPlan, { kind: 'change' }>,
  quiet = false,
  /** What came on with the change, turned off again with it. */
  also?: SettingDef,
) {
  // The only feedback of a quiet change: "Online lookup: Off", gone by itself, Undo if possible.
  const line = quiet
    ? d.type === 'action'
      ? plan.text
      : describeLine(d, plan.next, runtimeChoices(d))
    : '';
  const chip = () =>
    notices.post({ key: cardKey(d.id), kind: 'info', text: line, fadeMs: QUIET_FADE_MS });
  if (d.type === 'action') return quiet ? void chip() : undefined;
  const prev = plan.cur;
  const undoItem = plan.item;
  // Undo a list change: add back what was removed, or remove what was added.
  const back =
    d.type === 'list'
      ? Array.isArray(plan.next) && Array.isArray(prev) && plan.next.length < prev.length
        ? [...plan.next, undoItem ?? '']
        : (prev as string[])
      : prev;
  // No Undo when going back would delete something. Where it needs Approve (a switch that gives
  // access, turned off), Undo opens that card: with none the change could not be taken back from
  // the chat (emulator, 23 Dec).
  const risk = changeRisk(d, back, plan.next);
  if (risk === 'destructive') return quiet ? void chip() : undefined;
  const key = cardKey(d.id);
  const undo = () => {
    if (also) void apply(also, false);
    if (risk === 'critical') {
      const again = planSetting(d, 'set', back, plan.next, ctx(), runtimeChoices(d));
      if (again.kind === 'change') postApproval(d, again);
      return;
    }
    void apply(d, back, undoItem).then((why) =>
      report(key, why, `Undone: ${describeLine(d, back)}.`),
    );
  };
  if (quiet) {
    notices.post(
      {
        key,
        kind: 'info',
        text: line,
        href: SECTION_HREF[d.section],
        fadeMs: QUIET_FADE_MS,
        actions: [{ label: 'Undo', id: 'undo' }],
      },
      undo,
    );
    return;
  }
  notices.post(
    {
      key,
      kind: 'decision',
      text: plan.text,
      href: SECTION_HREF[d.section],
      actions: [{ label: 'Undo', id: 'undo' }],
    },
    undo,
  );
}

/**
 * Settings that can also be allowed for one request that was refused (the card then offers "Just
 * this once" first): going online sends the request out, and the owner may want only that one.
 */
export const ONE_OFF_SETTINGS: readonly string[] = ['online_lookup'];

function postApproval(
  d: SettingDef,
  plan: Extract<SettingPlan, { kind: 'change' }>,
  now = Date.now(),
  /** The refused request, when the card can allow just that (ONE_OFF_SETTINGS). */
  once?: string,
): string {
  const key = cardKey(d.id);
  const verb = plan.phrase[0].toUpperCase() + plan.phrase.slice(1);
  const oneOff = once !== undefined && ONE_OFF_SETTINGS.includes(d.id);
  notices.post(
    {
      key,
      kind: 'decision',
      text: oneOff
        ? `Go online for this? “Just this once” sends only this request, and Online lookup stays off. ${plan.consequence}`.trim()
        : `${verb}? ${plan.consequence}`.trim(),
      // Asked again: this card takes the place of the earlier one (they stacked, phone vc13).
      group: `approve:${d.id}`,
      actions: oneOff
        ? [
            { label: 'Just this once', id: 'once' },
            { label: 'Always allow online', id: 'approve' },
          ]
        : [{ label: 'Approve', id: 'approve' }],
      armAt: now + APPROVE_ARM_MS,
      expiresAt: now + APPROVE_EXPIRES_MS,
    },
    (actionId) => {
      if (oneOff && actionId === 'once') {
        // The setting is not touched: the request is asked again with its one-off yes
        // (online-access.ts), and says afterwards that online stayed off.
        grantOnlineOnce(once!);
        setTimeout(() => pendingRequests.settingOn(d.id), 0);
        return;
      }
      void apply(d, plan.next, plan.item).then((why) => {
        report(key, why, `Done: ${plan.phrase}.`);
        // A request that waited for this setting (pending-request.ts) carries on.
        if (!why && plan.next === true) setTimeout(() => pendingRequests.settingOn(d.id), 0);
      });
    },
  );
  if (d.type !== 'action') {
    approveCards.set(key, { id: d.id, next: plan.next });
    watchApproveCards();
  }
  return key;
}

/**
 * The Approve cards in the chat, by key: the setting and the value each would set. Once the
 * setting has that value by any way (the card, Settings, a connection's switch, a spoken
 * "turn on …"), its card goes: switched on by hand, the card stayed (phone, vc13 and vc16).
 */
const approveCards = new Map<string, { id: string; next: SettingValue }>();
let watchingCards = false;

const sameValue = (a: SettingValue, b: SettingValue) => JSON.stringify(a) === JSON.stringify(b);

/** Removes the Approve cards whose setting now has the value they would set. */
function settleApproveCards() {
  for (const [key, c] of approveCards) {
    const d = settingById(c.id);
    const shown = notices.all.some((n) => n.key === key);
    if (shown && !(d && sameValue(currentValue(d), c.next))) continue;
    notices.dismiss(key);
    approveCards.delete(key);
  }
}

/** Every change to the app's settings or a connection's switch is checked against the cards. */
function watchApproveCards() {
  if (watchingCards) return;
  watchingCards = true;
  onSettingsChange(settleApproveCards);
  onPrefsChange(settleApproveCards);
}

/** What a destructive change deletes, for the confirmation sheet. */
function deleteWhat(d: SettingDef, plan: Extract<SettingPlan, { kind: 'change' }>): DeleteWhat {
  const d0 = new Date();
  d0.setHours(0, 0, 0, 0);
  switch (d.id) {
    case 'delete_last_hour':
      return {
        kind: 'range',
        from: Date.now() - 3600_000,
        to: Date.now() + 60_000,
        label: 'the last hour',
      };
    case 'delete_today':
      return { kind: 'range', from: d0.getTime(), to: Date.now() + 60_000, label: 'today' };
    case 'delete_source':
      return { kind: 'source', source: String(plan.next) as 'notes' };
    case 'delete_everything':
      return { kind: 'everything' };
    case 'delete_picture_model':
      return { kind: 'pictureModel' };
    case 'delete_location_history':
      return { kind: 'locationHistory' };
    case 'forget_my_voice':
      return { kind: 'ownerVoice' };
    case 'folders':
      return { kind: 'folder', label: plan.item ?? '' };
    case 'routines':
      return { kind: 'routine', label: plan.item ?? '' };
    case 'search_photos':
      return { kind: 'photos', again: false };
    case 'remove_photo_index':
      return { kind: 'photos', again: true };
    case 'photo_folders':
      return { kind: 'photoFolder', label: plan.item ?? '' };
    case 'picked_files':
      return { kind: 'pickedFile', label: plan.item ?? '' };
    case 'folders_source':
      return { kind: 'folderSource' };
    case 'keep_memories': {
      const days = Number(plan.next);
      return {
        kind: 'keep',
        media: 'memories',
        line: plan.consequence,
        before: Date.now() - days * 86_400_000,
      };
    }
    default:
      return {
        kind: 'keep',
        media: d.id === 'keep_video' ? 'video' : d.id === 'keep_audio' ? 'audio' : 'stills',
        line: plan.consequence,
      };
  }
}

async function openDeleteSheet(d: SettingDef, plan: Extract<SettingPlan, { kind: 'change' }>) {
  const l = await deleteLines(deleteWhat(d, plan));
  requestDelete({
    ...l,
    run: async () => {
      const why = await apply(d, plan.next, plan.item);
      if (why) notices.post({ key: cardKey(d.id), kind: 'info', text: why });
    },
  });
}

/** The stretch of time a delete_range call names: minutes back from now, or from and to. */
export function rangeFromArgs(
  a: Record<string, unknown>,
  now = Date.now(),
): { from: number; to: number } | null {
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const minutes = num(a.minutes);
  const named = num(a.to);
  const to = named ?? now;
  const from = minutes !== null && minutes > 0 ? to - minutes * 60_000 : num(a.from);
  if (from === null || from >= to) return null;
  // Up to now: whatever arrived a minute after goes with it, as for the last hour.
  return { from, to: named === null ? now + 60_000 : to };
}

const spanLabel = (r: { from: number; to: number }) =>
  `${new Date(r.from).toLocaleString()} to ${new Date(r.to).toLocaleString()}`;

/** Delete a stretch of time: the sheet says what goes, deleteRange removes it, files and all. */
async function deleteRangeTool(a: Record<string, unknown>): Promise<string> {
  const r = rangeFromArgs(a);
  if (!r)
    return 'Nothing is deleted yet. How far back should it go? Say a length of time, or from when to when.';
  const label =
    typeof a.minutes === 'number'
      ? a.minutes === 1
        ? 'the last minute'
        : `the last ${a.minutes} minutes`
      : spanLabel(r);
  const l = await deleteLines({ kind: 'range', from: r.from, to: r.to, label });
  requestDelete({
    ...l,
    run: async () => {
      await deleteRange(r.from, r.to);
    },
  });
  return `Type DELETE on the sheet to delete everything from ${label}.`;
}

// --- A request refused because a setting is off ---

let watchingPending = false;

/** Once a request waits: every settings change is checked for the setting it needs coming on. */
function watchPending() {
  if (watchingPending) return;
  watchingPending = true;
  onSettingsChange(() => {
    const p = pendingRequests.waiting();
    const d = p ? settingById(p.setting) : undefined;
    if (p && d && d.store === 'settings' && currentValue(d) === true)
      // After the change's own "Done" line, so the request follows it in the chat.
      setTimeout(() => pendingRequests.settingOn(p.setting), 0);
  });
}

/**
 * Generic "needs a setting or permission → approve → continue": any on/off entry of the settings
 * registry works, also a connection switch or one whose effect asks for a phone permission
 * (calendar, contacts, location). A tool's handler only has to say which setting it needs
 * (e.g. `LocationAnswer.needs`) and the caller passes it here with the request as asked.
 *
 * [question] was refused because the on/off setting [id] is off. Its Approve card goes into the
 * chat at once (the same card "turn on …" gives, with the consequence), and the request is kept
 * (pending-request.ts): once the setting is on in time, by this card, another one or the
 * Settings screen, the chat asks it again by itself. Returns the line to add to the refusal:
 * what to tap, or where the setting is when it can't be offered here.
 */
export function offerBlockedSetting(
  id: string,
  question: string,
  now = Date.now(),
  /** The tool router's words for the request, so it carries on without being sorted again. */
  routed?: string,
  /** The request asks for advice that depends on that tool's reading (pending-request.ts). */
  advice = false,
): string {
  const d = settingById(id);
  if (!d) return '';
  const where = `Turn it on in Settings → ${SECTION_NAMES[d.section]} → ${d.name}.`;
  if (d.type !== 'boolean' || (d.android && iphone())) return where;
  const plan = planSetting(d, 'on', undefined, currentValue(d), ctx(), runtimeChoices(d));
  if (plan.kind !== 'change') return where;
  pendingRequests.remember(question, id, now, routed, advice);
  watchPending();
  postApproval(d, plan, now, question);
  return ONE_OFF_SETTINGS.includes(id)
    ? ONLINE_ONCE_OFFER
    : 'Tap Approve below to turn it on, and I’ll carry on with what you asked.';
}

/** The keep periods and what each is about (storage.ts retentionEstimate). */
const KEEP_KIND: Record<string, KeepKind> = {
  keep_video: 'video',
  keep_stills: 'stills',
  keep_thumbs: 'thumbs',
  keep_audio: 'audio',
};

/** A keep period's confirmation also says what the new period would use and whether it fits. */
function withEstimate(id: string, next: SettingValue, consequence: string): string {
  const kind = KEEP_KIND[id];
  if (!kind || typeof next !== 'number') return consequence;
  try {
    const line = keepEstimates(kind, [next])[next];
    return line ? `${consequence} It would use ${line}.` : consequence;
  } catch {
    return consequence;
  }
}

// --- What the settings are, for a question about the app (app-guide.ts) ---

/**
 * The settings on the page open now, each with the value the screen shows ("Speak answers: On"),
 * for the help tool's screen part. Empty when [path] is not a settings page.
 */
export function pageSettingLines(path: string | null | undefined, max = 40): string[] {
  const p = (path ?? '').replace(/\?.*$/, '').replace(/\/+$/, '');
  const sections = (Object.keys(SECTION_HREF) as SectionId[]).filter(
    (s) => SECTION_HREF[s] === p && !(s === 'data' && p === SECTION_HREF.privacy),
  );
  const platform = iphone() ? 'ios' : 'android';
  const out: string[] = [];
  for (const s of sections)
    for (const d of REGISTRY.filter((x) => x.section === s))
      if (!(d.android && platform === 'ios') && d.type !== 'action') {
        try {
          out.push(`${d.name}: ${formatValue(d, currentValue(d), runtimeChoices(d))}`);
        } catch {
          // a value that cannot be read just now is left out
        }
      }
  return out.slice(0, max);
}

/**
 * Every setting on this platform with its current value, from the registry, for the model to
 * answer from ("what does X do", "what should I change so that …"). The least that answers
 * is loaded: with [setting] (a registry id or group, the help tool's argument): that setting
 * alone, with its short description, its longer detail for the AI and its choices; with
 * [section]: that part of Settings, each with its short description; with neither: every part,
 * names and values only.
 */
export function settingsGuide(section?: string, setting?: string): string {
  const platform = iphone() ? 'ios' : 'android';
  const on = (d: SettingDef) => !(d.android && platform === 'ios');
  const value = (d: SettingDef) => formatValue(d, currentValue(d), runtimeChoices(d));
  // One setting (or a group) named: only those, in full, with the longer detail for the AI.
  const named = (setting && SETTING_GROUPS[setting]) || (setting ? [setting] : []);
  const picked = named.map(settingById).filter((d): d is SettingDef => !!d && on(d));
  if (picked.length)
    return picked
      .map((d) => {
        const choices = (runtimeChoices(d) ?? []).map((c) => c.label).join(', ');
        return (
          `${d.name} (More, top right → Settings → ${SECTION_NAMES[d.section]}): ${d.desc}.` +
          (d.detail ? ` ${d.detail}` : '') +
          (d.type === 'action' ? ' It is an action, done when asked.' : ` Now: ${value(d)}.`) +
          (choices ? ` Choices: ${choices}.` : '')
        );
      })
      .join('\n');
  const parts = (Object.keys(SECTION_NAMES) as SectionId[]).filter(
    (s) => !section || s === section,
  );
  const lines: string[] = [];
  for (const s of parts) {
    const defs = REGISTRY.filter((d) => d.section === s && on(d));
    if (!defs.length) continue;
    if (section) {
      lines.push(`Settings → ${SECTION_NAMES[s]}:`);
      for (const d of defs)
        lines.push(
          d.type === 'action'
            ? `- ${d.name} (an action): ${d.desc}`
            : `- ${d.name}: ${d.desc}. Now: ${value(d)}`,
        );
    } else
      lines.push(
        `${SECTION_NAMES[s]}: ${defs
          .map((d) => (d.type === 'action' ? d.name : `${d.name} (${value(d)})`))
          .join('; ')}`,
      );
  }
  return lines.join('\n');
}

// --- The tool ---

/**
 * Runs one app_setting call: returns the short line to say. [a] has been checked against the
 * tool's schema (setting is a registry id or 'all').
 */
export async function appSettingTool(a: Record<string, unknown>): Promise<string> {
  return (await appSettingResult(a)).text;
}

/**
 * [text]: what the tool says. [quiet]: a setting was changed and nothing more needs saying: the
 * result is self-evident, so a small status line with Undo was shown (postUndo) and the chat
 * adds no answer. A setting with its own instructions (`done`), a question about a value, a
 * change that needs Approve or a refusal always get an answer.
 */
export async function appSettingResult(
  a: Record<string, unknown>,
  /** The request, where a person's words made the call (asksToTurnOff). */
  question?: string,
): Promise<{ text: string; quiet?: boolean }> {
  const out: { quiet?: boolean } = {};
  const text = await runSettingTool(a, out, question);
  return { text, ...(out.quiet ? { quiet: true } : {}) };
}

async function runSettingTool(
  a: Record<string, unknown>,
  out: { quiet?: boolean },
  question?: string,
): Promise<string> {
  const id = typeof a.setting === 'string' ? a.setting : '';
  const platform = iphone() ? 'ios' : 'android';
  // What another app or the phone keeps (setting-fill-logic.ts settledWhose): said, nothing opened.
  if (a.do === 'remove' && typeof a.value === 'string' && a.value.startsWith(ELSEWHERE))
    return deleteElsewhere(a.value.slice(ELSEWHERE.length));
  // "All" with a removal is everything Sidekick saved: the DELETE sheet asks first, as for the
  // setting itself (phone, 20 Dec: such a request was filled as all and only listed Settings).
  if (id === 'all' && a.do === 'remove')
    return runSettingTool({ ...a, setting: 'delete_everything', do: 'set' }, out);
  if (!id || id === 'all') {
    const names = Object.values(SECTION_NAMES).join(', ');
    return `Ask about one part of Settings: ${names}. Or name the setting.`;
  }
  if (SETTING_GROUPS[id]) {
    // Several settings named at once: each said; a change asks which one.
    const defs = SETTING_GROUPS[id]
      .map(settingById)
      .filter((x): x is SettingDef => !!x && !(x.android && iphone()));
    const asking = a.do === undefined || a.do === 'get' || a.do === 'list';
    if (!asking || a.value !== undefined)
      return `Which one? ${defs.map((x) => x.name).join(', ')}.`;
    return `${defs.map((x) => describeLine(x, currentValue(x), runtimeChoices(x))).join('; ')}.`;
  }
  const d = settingById(id);
  if (!d) return 'I don’t know that setting.';
  if (d.android && iphone()) return d.ios ?? `${d.name} isn’t on iPhone.`;
  if (d.id === 'delete_range') return deleteRangeTool(a);
  const choices = runtimeChoices(d);
  const op = settingOp(d, a.do, a.value);

  if (op === 'list') {
    const lines = sectionDefs(d.section, platform).map((x) =>
      describeLine(x, currentValue(x), runtimeChoices(x)),
    );
    return `${SECTION_NAMES[d.section]} settings: ${lines.join('; ')}.`;
  }

  // Routines: pausing or resuming one by name.
  if (d.id === 'routines' && (op === 'on' || op === 'off')) {
    const want = String(a.value ?? '')
      .trim()
      .toLowerCase();
    const r = want ? listRoutines().find((x) => x.action.toLowerCase().includes(want)) : undefined;
    if (!r)
      return `Which routine? ${
        listRoutines()
          .map((x) => x.action)
          .join(', ') || 'There are none.'
      }`;
    updateRoutine(r.id, { paused: op === 'off' });
    const plan: SettingPlan = {
      kind: 'change',
      next: null,
      cur: null,
      risk: 'normal',
      phrase: '',
      consequence: '',
      text: `${op === 'off' ? 'Paused' : 'Resumed'}: ${r.action}.`,
    };
    notices.post(
      {
        key: cardKey(d.id),
        kind: 'decision',
        text: plan.text,
        actions: [{ label: 'Undo', id: 'undo' }],
      },
      () => updateRoutine(r.id, { paused: op !== 'off' }),
    );
    return plan.text;
  }

  // A delete of all there is, asked about and not run (the argument pass's readings of how much
  // is asked were unsure or at odds, setting-fill-logic.ts; or the request asked what it does):
  // what it deletes is said and the person chooses. Nothing is deleted.
  if (d.whole && op === 'get') return `${d.name}: ${d.desc}. ${ASK_HOW_MUCH}`;
  const plan = planSetting(d, op, a.value, currentValue(d), ctx(), choices);
  // A switch named with neither on, off nor a question of its state, also when asked once more
  // (setting-fill-logic.ts): its state is said and the person is asked which.
  if (plan.kind === 'say')
    return d.type === 'boolean' && a.do === undefined && a.value === undefined
      ? `${plan.text} ${ASK_ON_OFF}`
      : plan.text;
  plan.consequence = withEstimate(d.id, plan.next, plan.consequence);
  if (question !== undefined && plan.risk === 'normal' && asksToTurnOff(d, plan.next, question)) {
    plan.risk = 'critical';
    plan.consequence = 'Sidekick then can’t use it until you turn it on again.';
    plan.text = approvalLine(plan.risk, plan.phrase);
  }
  switch (plan.risk) {
    case 'normal': {
      const why = await apply(d, plan.next, plan.item);
      if (why) return why;
      // The start or end of hours that are off would change nothing: their switch comes on with
      // it, and both are said.
      const sw = switchOfTime(d);
      if (sw && currentValue(sw) !== true && changeRisk(sw, true, false) === 'normal') {
        if (!(await apply(sw, true))) {
          plan.text = `${plan.text} ${describeLine(sw, true)}.`;
          postUndo(d, plan, false, sw);
          return plan.text;
        }
      }
      // Self-evident unless the setting has its own words to say (a page it opened, steps).
      out.quiet = d.done === undefined;
      postUndo(d, plan, out.quiet);
      return d.done ?? plan.text;
    }
    case 'critical':
      postApproval(d, plan);
      return plan.text;
    case 'destructive':
      await openDeleteSheet(d, plan);
      return plan.text;
  }
}
