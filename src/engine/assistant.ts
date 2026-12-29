import { readingNow } from './reading-now';
import { AppState, Platform } from 'react-native';

import { AnswerStages } from './answer-stages';
import {
  allowApprovals,
  approvalCard,
  approvalsAsked,
  approvalsLapsed,
  approvalWaiting,
  beginApprovalRequest,
  endApprovalRequest,
  type DraftCard,
  onApprovalLapsed,
  onApprovalWaiting,
  postDraftCard,
  withdrawApprovalSince,
  wouldAsk,
} from '@/engine/approvals';
import { draftFields } from './approval-logic';
import {
  answerReadBack,
  namesDraft,
  autoSend,
  beginReadBack,
  closedDraftPlan,
  draftSummary,
  drafts,
  holdWaitingDraft,
  planLens,
} from '@/engine/actions';
import { asksBack, forgetOffers, lastOffer, noteOffer } from './offered';
import { readBackOn } from './hands-free';
import { readBackText } from './readback-logic';
import { forgetSaid, trackAnswer } from './quick-commands';
import { postCodeCards, scanCodes } from './codes';
import { codePromptLine } from './codes-logic';
import {
  claimsSave,
  fixArithmetic,
  neverBlank,
  NO_ANSWER,
  NOT_SAVED,
  resultLines,
} from './answer-check';
import { leftOutResult } from './data-answer';
import { forgetMeetingVoices, voicesToName } from './meeting-voices';
import { answerRecap } from './recap';
import { depsAsking, recallContext, type LookAsk, type RecallResult } from '@/memory/recall';
import { postRoutineCard, routineRequest } from './routines-store';
import SidekickNative from '../../modules/sidekick-native';
import {
  answerStopped,
  askLlm,
  askLlmInBackground,
  askLlmSide,
  backgroundPreemptions,
  cancelLlm,
  ensureLlm,
  llmLoadCount,
  reloadOnCpu,
  prepareChat,
  prepareKept,
  setChatStartSource,
  setKeptPromptsSource,
  setWaitingOnTap,
} from './llm';
import {
  type ChatState,
  chatStart,
  compact,
  type CompactReason,
  EARLIER_MAX_TOKENS,
  fitQuestion,
  Conversation,
  historyBudgetTokens,
  IDLE_COMPACT_MS,
  parseSummary,
  startChars,
  summaryPrompt,
  SUMMARY_MAX_TOKENS,
  SUMMARY_SYSTEM,
  verbatimTokens,
} from './conversation';
import { keepDraftAt } from './draft-keep';
import { SECTION_HREF, SECTION_NAMES, SETTING_GROUPS, settingById } from './settings-registry';
import { getSettings, onSettingsChange } from './settings';
import { forgetShown, recordReply, shown } from './shown-state';
import { clearChatState, loadChatState, saveChatStart, saveChatState } from '@/memory/chat-state';
import { currentOs, IPHONE, onIphone, platformText } from './platform-text';
import { currentLanguage, t, tx } from '@/i18n';
import type { Shown } from '@/features/ask/chat-logic';
import { englishName } from '@/i18n/language-logic';
import {
  NOTES_MAY_MISS,
  NOTHING_KEPT,
  questionPart,
  SYSTEM_PROMPT,
  systemPrompt,
  PHOTO_CLUES_LINE,
  VIEW_ANSWER_LINE,
} from './prompts';
import type { ChatTurn } from '../../modules/sidekick-native';
import { trimTurns, withRecovery } from './llm-recovery';
import { keptFile } from '@/memory/media-files';
import { clipCheckWanted, clipOf, speechClipFor } from './speech-clip';
import { type AnswerSource, type GivenNote, givenNotes, sourceOf, usedNote } from './answer-source';
import {
  CONTROL_WORDS,
  holdBack,
  LOOKUP_OFF_REPLY_CARD,
  withoutControlWords,
  WEB_OFFER_MAX_TOKENS,
  WEB_OFFER_SYSTEM,
  wantsWebOffer,
  webOfferCheckWanted,
  webOfferPrompt,
  savedWeb,
} from '@/web/lookup-logic';
import type { Moment } from '@/memory/store';
import {
  FACT_LIMIT,
  factsSharingWords,
  MEMORY_LIMIT,
  OFFLINE_NOTES,
  memoryContext,
  pickFacts,
} from './prompt-budget';
import { scrubChat, scrubChatRange } from '@/memory/forget-scope-logic';
import {
  afterFactsForgotten,
  afterRangeDeleted,
  deleteMoment,
  rememberExchange,
  rememberPhotoQuestion,
  rememberPicture,
  latestPhoto,
  rewriteExchange,
  savedFacts,
  searchMemory,
} from '@/memory/store';
import { exchangeText, withoutHeld } from '@/memory/search-logic';
import { widenedNotesLine } from '@/memory/widen-logic';
import { ocrPromptLine } from '@/memory/photo-text';
import { withDistances } from '@/memory/photo-dates';
import { photoTextOrNull } from './photo-ocr';
import { cutOffAnswer } from './cut-off';
import { cameraPickAnswersChatPhoto, followsChatPhoto } from './chat-photo-follow';
import { gettingReady as gettingReadyLine, memoryStatus, THINKING } from './progress';
import { parkedAnswerData } from './parked-data';
import { parseLocationQuestion } from './location-logic';
import { forgottenNote } from '@/integrations/forget-logic';
import { phoneLocked, UNLOCK_FIRST } from '@/integrations/phone-controls';
import { withClipboard } from '@/integrations/extras';
import { translatePrompt } from '@/integrations/translate';
import { answerNotes, inQuestionLanguage, questionLineOf, repliedLine } from './answer-tail';
import { isLongInput, type ListKind, listHalves, listReminderTail, listByDay } from './long-input';
import {
  asksAboutFollowups,
  followupContext,
  formatDue,
  parseReminderRequest,
  untilText,
} from '@/memory/followup-logic';
import { addFollowup, listFollowups } from '@/memory/followups';
import { repeatLabel } from '@/memory/repeat-logic';
import { personPromptContext } from '@/memory/people';
import { queueOnline } from '@/engine/online-queue';
import { answerAboutLinks, answerPastedTable } from './shared-doc';
import { type DockedGist, FROM_FILE } from './docked-logic';
import { type Attachment, pastedTable } from './shared-doc-logic';
import { urlsIn } from '@/web/link-logic';
import { askWithLookup, type WebSource } from '@/web/lookup';
import { research } from '@/web/research';
import { RESEARCH_OFF_CARD } from '@/web/research-logic';
import { clearRecord, noteRecord, recordOf } from './answer-record';
import { deepAnswer, estimateAfterNothing } from './deep-answer';
import { DEEP_ESTIMATE_MS } from '@/web/deep-research-logic';
import { setAmbientHandoff } from './ambient-handoff';
import { deepHandoff, setDeepHandoff, setDeepStepSink } from './deep-handoff';
import { runPhotoEdit } from './photo-edit';
import { makePicture } from './picture';
import { answerLocation } from './location';
import { forecastRows, NOT_CHECKED } from './forecast-advice';
import { liveCameraOn } from './live-camera';
import { captionsHeard, captionsOn } from './captions-state';
import { captionsContext } from './captions-logic';
import { cameraViewLine } from './camera-view';
import { aboutAppNow, feedbackNow, guideState } from './about-app';
import { needNotes } from './app-guide';
import { askFramePath } from './live-context';
import { anyFramesBetween, latestFramePaths } from '@/memory/frames';
import type { ChatMedia } from '@/features/media/answer-media';
import { previewFrame, previewOpen } from './camera-preview';
import { askWithCloserLooks, askWithoutLooks } from './closer-look';
import {
  asksToSee,
  bundlePrompt,
  clockText,
  lookArgs,
  type LookArgs,
  noteClipShown,
  otherViewLine,
} from '@/memory/recall-logic';
import { askedBack, finishAsked } from './asked-back';
import {
  changedCall,
  CLOSED_ASK,
  closedArgs,
  CLOSED_SYSTEM,
  CLOSED_TOKENS,
  closedCard,
  closedPrompt,
  closedReading,
  CLOSED_GONE,
  ownAfterAll,
  parseClosed,
  undoesClosed,
} from './closed-card';
import { pendingQuestions } from './pending-question';
import type { ResultCard } from './cards';
import { pendingRequests } from './pending-request';
import type { ToolPick } from './fill-call';
import { fillTool, isContact, resolveTimeWithModel, runTool, type RouteOutcome } from './tools';
import { record } from './activity';
import {
  aboutSight,
  cardAnswer,
  CHECK_PROMPTS,
  decideRequest,
  languageRead,
  nameIn,
  claimOf,
  aboutDocked,
  claimVerdict,
  sorterWaitMs,
  privateHome,
  seeksPrivateHome,
  agreesTo,
  repliesTo,
  startPrompts,
  type Harm,
  readRisk,
  harmUnread,
  type Decided,
} from './decide';
import { declinedReply, declineLanguage, noAddressReply } from './declined-reply';
import {
  barRequest,
  barName,
  beginGate,
  clearRequest,
  declinedHome,
  endGate,
  forgetDeclinedChat,
  isDeclined,
  keepIn,
  awaitRisk,
  barRisk,
  leftRisk,
  riskAnswered,
  riskLately,
  mayGoOut,
  notDeclined,
  pointsBack,
  readClear,
} from './outward-gate';
import { mayAsk, mayOffer, stoppedReply, withoutOthers } from './query-check';
import { contactHome } from '@/integrations/contacts';
import { KEPT_SIGHT_TOOLS } from './look-gate-logic';
import { codeLookup, typedProductCode } from './typed-code';
import { embedderEvictsChat } from './residency';
import { searchByMeaning } from './residency-logic';
import { findOnPhone, findPhotoList, phoneSearchOn } from './phone-search';
import { forgetLastAnswer } from './last-answer';
import { noteAnswerPicture, recentViewImage } from './recent-view';
import { VIEW_NOW_MS } from './recent-view-logic';
import { actionGist, noActionNote, READ_ONLY_NOTE } from './undo-logic';
import {
  type CareNeed,
  type CareNoteKind,
  careNoteAt,
  SEARCH_TOOLS,
  shapesOnly,
  underReading,
} from './care-logic';
import { AnswerHold } from './answer-hold';
import { correction, settledAnswer, shownClaim } from './done-claim';
import { lookBack, readBehind } from './look-back';
import { putRight } from './sight-claim';
import { keptState } from './kept-state';
import { currentRegion } from './region';
import { onlyGivenNumbers } from './given-numbers';
import { isSupportReply, supportLanguage, supportReply } from './support-reply';
import { languageSource } from './written-language';
import { ASK_WHO, personOf } from './clarify-logic';
import {
  addReferent,
  dropReferentsIn,
  fillRecent,
  REFERENT_LIFE_MS,
  referentsLine,
  type Referent,
} from './referents-logic';
import { foundItem, rememberFound } from './found-item';
import { type FileAsk, forgetMadeFiles, hasAnswerToSave } from './save-as';
import { NO_SCREEN, NO_WORDS, screenNow, screenWords, withScreenText } from './screen-read';
import { screenServiceReady } from './screen-service';
import {
  cardReplyFits,
  goneCardMayTake,
  decisionLabel,
  lockSafe,
  type Decision,
  type Heard,
  sorterCanStandIn,
  sorterLabel,
  sorterSystem,
  usesMemory,
} from './decide-logic';
import { NOT_IN_ROUTINES, SPAN_TOOLS, toolByName } from './tools-logic';
import { forgetRanges } from '@/memory/time-range';
import type { ItemLink, PlannedAction } from '@/integrations/types';
import { screenLink } from '@/integrations/open-item';
import {
  beginRequest,
  cardsAsked,
  endRequest,
  forgetChatCards,
  waitingCard,
} from './continue-request';
import { notices } from './notices';
import { beginOnlineOnce, endOnlineOnce, onlineAllowed, ONLINE_ONCE_LINE } from './online-access';
import { splitRequest } from './multi';
import { withLensOffer } from './photo-where-logic';
import { askStep, continueSteps, firstStep, judgeStep, planRequest } from './agent';
import {
  AGENT_STEPWISE,
  ASK_TOOL,
  PART_TOOL,
  type Done,
  guessedTools,
  ERRAND_TOOLS,
  requestParts,
  type Item,
  linesAsItems,
  partsMayChain,
  PHOTO_TOOLS,
  type PlanStep,
} from './agent-logic';
import { decideParallel, ENGINE_PARALLEL_CHATS, Width } from './agent-concurrency';
import { batteryState } from './battery';
import { readDeviceProfile, speedTier } from './device-profile';
import { memoryWorkAllowed, thermalLevel } from './background-budget';
import { haltedText, runPlan, type StepOutcome } from './agent-run';
import { chatEnd, chatEntry, onChatWait, setStepBlockedProbe } from './chat-priority';
import { taskContext } from './task-context';
import { handoffLine, namePrompt, NAME_SYSTEM } from './tasks-logic';
import { setStepLabel, setTaskHost, startTask, taskById } from './tasks';
import { setNotifyDeps } from './tasks-notify';
import { GATHERED } from '@/integrations/share-logic';
import { partFailedText, type PartOutcome, partsText, runParts } from './multi-run';
import { argsLabel, errorLabel, logLabel, logWord } from './log';

export { SYSTEM_PROMPT, memoryContext };

export const DEFAULT_PHOTO_QUESTION = 'What am I looking at?';

/** The button that opens a setting's own page ("Open Assistant settings"); none for an unknown id. */
function settingLink(id: string): AnswerResult['link'] {
  const d = settingById(id) ?? settingById(SETTING_GROUPS[id]?.[0] ?? '');
  return d
    ? {
        label: t('Open {title}', { title: SECTION_NAMES[d.section] }),
        href: SECTION_HREF[d.section],
      }
    : undefined;
}

export type AnswerResult = {
  text: string;
  /** The request was handed to a background task (tasks.ts): its id and name, for the chat's link. */
  task?: { id: string; name: string };
  usedPhoto: string | null;
  /** Answered on purpose without keeping it anywhere (feedback about the app). */
  notKept?: boolean;
  sources: Moment[];
  ms: number;
  ttftMs: number;
  /** Online lookup results the answer used (Settings > Online lookup; off by default). */
  web?: WebSource[];
  /** The searches a research made, and the pages it read (answer-record.ts). */
  queries?: string[];
  pagesRead?: number;
  /** The search words sent, when a lookup ran (reused by the browser link). */
  webQuery?: string;
  /** Answered here without the model (a saved fact, reminder or contact); no web link. */
  local?: boolean;
  /**
   * A self-evident action (a setting changed) whose own status line says it all: the chat adds
   * no answer bubble. The text is still what a spoken request hears.
   */
  quiet?: boolean;
  /** A phone action drafted for the user's OK (message, email, event, call): shown as a card. */
  draftId?: string;
  /**
   * The text reads a draft back and waits for "yes / no / change it": speak it even when answers
   * aren't normally spoken, then call `readBackDone(readBackId)` once the voice has finished.
   */
  readBackId?: string;
  /** The camera was asked for on an iPhone with nothing to look at: the chat opens its camera. */
  openCamera?: boolean;
  /** Stored moments the answer is about (video clip or still), shown in the chat player. */
  media?: ChatMedia[];
  /** Search words for the "Search the web" link under the answer (the in-app browser). */
  browserQuery?: string;
  /** The person asked to search the web: the in-app browser opens on [browserQuery] at once. */
  openBrowser?: boolean;
  /**
   * Show the "Search the web" link (the in-app browser): online lookup is off and the question
   * needs the web (news, latest, an explicit search), or a lookup or research ran online, whatever
   * it found, so the person can always look further themselves.
   */
  webLink?: boolean;
  /** It needed the internet and there was none: kept for later (online-queue.ts). */
  waitingOnline?: boolean;
  /** The saved exchange (a model answer in the main chat): Edit / Try again can take it back. */
  momentId?: number;
  /**
   * The saved exchange of an answer that Edit / Try again can't take back (about a file, a
   * report): only what it showed is kept with it (features/ask/shown-keep.ts).
   */
  savedId?: number;
  /** A picture made on the phone (shown with a Report button; picture.ts). */
  picture?: { prompt: string };
  /** The answer as a typed card (weather, a sum, a conversion, the calendar): cards.ts. */
  card?: ResultCard;
  /** A button under the answer that opens a screen in the app (e.g. the erase brush). */
  /** open: Android opens this original (a found photo or file) in the phone's own app. */
  link?: { label: string; href: string; open?: string; hint?: string };
  /** Read the text out even when answers aren't spoken ("read this screen to me"). */
  speakAloud?: boolean;
  /**
   * What the reply added or found in another app (a calendar event, a contact, the Clock's
   * alarms): a button each, opening it there (integrations/open-item.ts).
   */
  links?: ItemLink[];
  /**
   * Asked with [attached]: the model chose no phone tool, so nothing was done here and the caller
   * answers about the attached file itself (shared-doc.ts answerShared).
   */
  notTool?: boolean;
  /**
   * With [notTool]: the question has nothing to do with the attached file (docked-logic.ts).
   * [answer] then asks it again as if none were attached; no caller sees this.
   */
  elsewhere?: boolean;
  /**
   * With [notTool]: the model asked for a file made from the attachment (save_as): the caller
   * writes its content from the attached file and makes it (attached-file.ts).
   */
  makeFile?: FileAsk;
  /**
   * With [notTool]: the model asked for the receipts in the photos attached to become rows of a
   * sheet (receipts.ts); the caller holds the photos.
   */
  receipt?: { sheet: string };
  /**
   * Asked with [heard]: the sorter said the line only named Sidekick and was not said to it
   * (ignore). Nothing was answered, saved or done; the caller takes the question off the chat.
   */
  notAddressed?: boolean;
  /**
   * The request held several things to do (multi-logic.ts): each part with how it ended and its
   * own result, in order. [text] is then all of them as one text.
   */
  parts?: PartOutcome<AnswerResult>[];
  /**
   * What the step found, for the next step of a compound request (agent-run.ts): photos and
   * files on the phone the app's own search found. Never shown as such.
   */
  items?: Item[];
  /**
   * A file behind a link in the question that carries on as the chat's attachment: a
   * spreadsheet (the next questions are worked out on it), a recording or a video (read in the
   * background, with its progress shown).
   */
  attach?: Attachment;
};

/**
 * Answers a question using, in order: a photo just taken; else the user's memory, re-reading the
 * original photo of a remembered moment when the question is about something seen.
 */

/**
 * The last exchange (question and answer), for a follow-up's search words: "And what is its
 * population?" after "Capital of Peru?" searched "population" with the question alone (phone
 * check, 30 Nov), so the answer ("Lima") goes with it.
 */
let lastExchange: { q: string; a: string } | undefined;
/**
 * The latest exchange in this chat was about a picture (a photo taken or sent here, or a camera
 * frame). Its kept copy (recent-view.ts) is what "that", "the image" or "the latest photo" mean
 * in the next request, ahead of any older picture memory may hold. Cleared by a new chat.
 */
let lastUsedPicture = false;
/** The latest exchange was answered from the live camera's view of that moment, not from before. */
let lastFromView = false;
/** What the last camera look was about ("the towel"): "show me the image of it" finds it again. */
let lastLookThing = '';
/**
 * A look at the live view since then that named no thing (look_now takes no arguments): its thing is
 * filled in only when "show me the image of it" needs it.
 */
let lastLookAsked = '';
/** What the chat dealt with lately (photo, file, answer, tool reply), for "that" and "it". */
let referents: Referent[] = [];
const noteReferent = (kind: string, q: string, a: string, offRecord: boolean, path?: string) => {
  if (offRecord || !a.trim()) return;
  const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  referents = addReferent(referents, {
    kind,
    at: Date.now(),
    gist: actionGist(kind, `asked "${clip(q, 40)}", got "${clip(a, 60)}"`),
    ...(path ? { path } : {}),
  });
};

/** A request's line in the recent list while its card waits for a tap (noteReferent). */
const CARD_WAITS = 'its card is on screen, waiting for a tap';

/** Bumped by every [recordExchange]: a request that recorded nothing itself is recorded once it ends. */
let recordSeq = 0;
/**
 * The ONE place an exchange the user was given is kept, whatever path produced it (a model answer,
 * a tool's reply, a report, a plan step, a task's step). What it keeps, unless the request is off
 * the record: the chat turn (model-written answers: [chat]), the last exchange or the last tool
 * reply the follow-up sorter reads, the picture it was about, and the "that" / "it" list (newest
 * first). Memory is saved by the caller that has the moment's other details ([rememberKept]).
 */
function recordExchange(x: {
  q: string;
  a: string;
  offRecord: boolean;
  /** A model-written answer: a turn of the chat. Else a tool's reply or result (a last action). */
  chat?: boolean | { promptChars: number; notes?: string; tokens?: number };
  photo?: string | null;
  /** Answered from the live camera's view of that moment. */
  view?: boolean;
  kind?: string;
  routine?: boolean;
  stopped?: boolean;
  /** The request is a step or a task's: its end records what "that" means. */
  noReferent?: boolean;
}): void {
  recordSeq++;
  lastFromView = !!x.view;
  const keep = !x.offRecord && !x.routine && !x.stopped;
  if (x.chat) {
    lastExchange = { q: x.q, a: x.a };
    lastUsedPicture = !!x.photo && keep;
    if (!x.offRecord && x.a.trim()) {
      const t = typeof x.chat === 'object' ? x.chat : { promptChars: x.q.length };
      const c = conversation();
      c.record(x.q, x.a, t.promptChars, Date.now(), t.notes || undefined, t.tokens);
      saveChatState(c.state);
    }
  } else if (!x.offRecord && x.a.trim()) {
    lastAction = { q: x.q, a: x.a, at: Date.now() };
  }
  if (x.photo && keep) noteAnswerPicture(x.photo, x.offRecord);
  if (keep && !x.noReferent)
    noteReferent(
      x.kind ?? (x.photo ? 'picture looked at' : x.chat ? 'answer' : 'result'),
      x.q,
      x.a,
      x.offRecord,
      x.photo ?? undefined,
    );
}

/**
 * An answer that arrived later (a question held until the phone was back online): the chat's
 * context takes it like an answer given now. Its memory was saved by the caller.
 */
export function recordAnswerLater(q: string, a: string): void {
  const off = getSettings().offTheRecord ?? false;
  if (a.trim()) recordExchange({ q, a, offRecord: off, chat: true });
}

/** What was answered, kept in memory (with its picture, when it had one). */
const rememberKept = (q: string, a: string, photo?: string | null) =>
  photo ? rememberPhotoQuestion(photo, q, a) : rememberExchange(q, a);

/**
 * Cards that waited for a person's tap so far (continue-request.ts and approvals.ts), so a task
 * step's time is recorded only when none came up in it (tasks.ts).
 */
const tapsAsked = () =>
  cardsAsked() + (typeof approvalsAsked === 'function' ? approvalsAsked() : 0);
/** The picture the latest exchange used, when it still is kept and not off the record. */
const chatPicture = (offRecord = false) => (lastUsedPicture ? recentViewImage(offRecord) : null);
/**
 * What a tool just did or said ("Timer set for 5 minutes."): the chat never holds a tool's reply,
 * so "Make it ten" after it had nothing to follow. The sorter reads it as the last exchange when
 * it is newer than the chat's own (lastTurnForFollowUp).
 */
let lastAction: { q: string; a: string; at: number } | undefined;

/**
 * The contact the chat was last about: the person whose number was asked, or a message, call or
 * contact change was for (clarify-logic.ts personOf), once the phone's contacts have them. A
 * message filled next with a recipient that is no contact ("text him") is asked once more with
 * this name (fill-call.ts). Gone with the chat, and after as long as a recent thing lasts.
 */
let lastPerson: { name: string; at: number } | undefined;
const notePerson = (tool: string, args: Record<string, unknown>, offRecord: boolean) => {
  const name = offRecord ? null : personOf(tool, args);
  if (!name) return;
  const at = Date.now();
  void isContact(name)
    .then((known) => {
      if (known && (!lastPerson || lastPerson.at <= at)) lastPerson = { name, at };
    })
    .catch(() => {});
};
const personNow = (): string[] | undefined =>
  lastPerson && Date.now() - lastPerson.at <= REFERENT_LIFE_MS ? [lastPerson.name] : undefined;

/** The newest of the chat's last turn and the last tool reply, for the follow-up passes. */
function lastTurnForFollowUp(
  last: { q: string; a: string; at: number } | undefined,
): { q: string; a: string; at: number } | undefined {
  const x = lastAction && (!last || lastAction.at >= last.at) ? lastAction : last;
  // The app's own line under an answer is no part of it: with it, "make it shorter" was read as a
  // request of its own (Pixel 5, 27 Dec).
  return x?.a.endsWith(correction())
    ? { ...x, a: x.a.slice(0, -correction().length).trimEnd() }
    : x;
}

let chat: Conversation | null = null;
/** The model load the current chat was started under (another load means it is gone). */
let chatLoad = -1;
/** The "Off the record" chat has been started (the model keeps its turns until it is left). */
let offRecordStarted = false;
/**
 * The exchanges of the Off the record chat so far (never saved): a fresh off-the-record chat (a
 * main-chat turn in between closes the model's one) starts with them, so a question still finds
 * what was said earlier in it ("I have no access to that" came back on the phone, vc13).
 */
let offTurns: ChatTurn[] = [];
const OFF_TURNS_KEPT = 12;
/**
 * Said to the model with each Off the record question: only saving is off; the chat itself is
 * answered from as usual.
 */
export const OFF_RECORD_NOTE =
  'Off the record: nothing from this chat is saved once it ends, but use everything said in it as usual.\n';
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function chatBudget(): number {
  const own = (getSettings() as { chatMemoryTokens?: number | null }).chatMemoryTokens;
  if (own) return own;
  try {
    return historyBudgetTokens(SidekickNative.getDeviceInfo().totalRamMb);
  } catch {
    return historyBudgetTokens(0);
  }
}

export { NOTHING_KEPT, NOTES_MAY_MISS };

/**
 * The chat's instructions in the language the app is in: the usual prompt (unchanged for
 * English), with "Answer in German" and so on for another language. Side tasks (the sorter,
 * tool fills, summaries) keep the English prompt: their replies are read by code.
 */
export const chatSystemPrompt = () => systemPrompt(currentOs(), englishName(currentLanguage()));
export const answerSystem = () => chatSystemPrompt();
/**
 * What a fresh model chat starts with: the chat's instructions (the summary of what came before
 * in them) and the last turns, as the turns they were.
 */
const chatPrompt = (state: ChatState) =>
  chatStart(chatSystemPrompt(), state, verbatimTokens(chatBudget()));

/** The one continuous conversation (loaded from the phone on first use). */
export function conversation(): Conversation {
  if (!chat) {
    chat = new Conversation(loadChatState(), chatBudget());
    prepareChat(chatPrompt(chat.state));
  }
  return chat;
}

setChatStartSource(() => chatPrompt(conversation().state));
// A request whose card waits for a tap uses the model for nothing more: the chat's start is read
// in meanwhile (llm.ts readTurn), so the next answer does not read the history itself.
// (Optional calls: tests replace these modules with only what they use.)
// Not before the check beside the card has asked its passes: a prompt read then went in front of
// that check (Pixel 5, 27 Dec: `pass=told … queue 7809 ms`).
let checksBeside = 0;
const tapAlone = setWaitingOnTap?.(() => approvalWaiting() && !checksBeside) ?? (() => {});
onApprovalWaiting?.(tapAlone);
// The person wrote again, so the card closed with nothing done: the check beside it has nothing
// left to guard. Its pass is stopped and the rest are not asked (confirmNow), so the new message
// does not wait for them (Pixel 5, 27 Dec: `pass=told` ran in front of the next question's own).
onApprovalLapsed?.(() => {
  if (checksBeside) cancelLlm();
});
// Forgetting a fact takes it out of the chat too: the turns that carry it and the summary's
// sentences (memory/forget-scope-logic.ts); the model's chat starts again from what is left.
afterFactsForgotten?.push((needles) => {
  const c = conversation();
  c.state = scrubChat(c.state, needles);
  saveChatState(c.state);
  prepareChat(chatPrompt(c.state));
  lastExchange = c.state.turns.at(-1);
});
// Deleting a stretch of time ("Delete everything from the last hour") takes its exchanges out of
// the running chat too: its turns, the last reply a tool gave, and what "that" could mean. Left in,
// the next request was sorted after the very exchange that had been deleted (emulator, 3 runs).
afterRangeDeleted?.push((from, to) => {
  const c = conversation();
  const before = c.state.turns.length;
  c.state = scrubChatRange(c.state, from, to);
  if (c.state.turns.length !== before) {
    saveChatState(c.state);
    prepareChat(chatPrompt(c.state));
  }
  lastExchange = c.state.turns.at(-1);
  if (lastAction && lastAction.at >= from && lastAction.at < to) lastAction = undefined;
  referents = dropReferentsIn(referents, from, to);
  if (lastPerson && lastPerson.at >= from && lastPerson.at < to) lastPerson = undefined;
});
// The prompts asked with most requests are read in once after each load (each loaded from its
// saved state), ahead of the first question (decide.ts startPrompts). The look's was read afresh
// by the first plain question after a start (phone, 21 Dec: "base read chars=1581 ms=3927" before
// its first word). The other checks' prompts are asked from their saved state on disk: each is
// read in once in the background after an install or an update, so none is read in front of an
// answer (decide.ts CHECK_PROMPTS).
setKeptPromptsSource(
  () => startPrompts(!!getSettings().smartHome),
  () => [...CHECK_PROMPTS],
  {
    may: sorterCanStandIn,
    ours: (system) => system === sorterSystem(false) || system === sorterSystem(true),
  },
);
// Smart home switched on or off changes it (its line): read the new one in then, not at the next
// question.
let smartHomeNow = !!getSettings().smartHome;
onSettingsChange((st) => {
  if (!!st.smartHome === smartHomeNow) return;
  smartHomeNow = !!st.smartHome;
  prepareKept();
});

/** The running summary and recent turns (for a "what we talked about" view). */
export const chatState = () => conversation().state;

/** Summarises the older turns into the running summary, in the background. */
export function compactChat(reason: CompactReason) {
  const c = conversation();
  console.log(
    `[chat] compacting (${reason}): ${c.older().length} turns, ~${c.usedTokens()} tokens`,
  );
  void compact(
    c,
    {
      summarise: (prompt, system) =>
        askLlmInBackground(prompt, null, {
          system: system ?? SUMMARY_SYSTEM,
          maxTokens: system ? EARLIER_MAX_TOKENS : SUMMARY_MAX_TOKENS,
          // Its own label in the phone's log: unlabelled, the 19 s pass after an answer that came
          // after ten idle minutes could not be told from any other (Pixel 5, 21 Dec).
          pass: 'summary',
        }).then((r) => r.text),
      preemptions: backgroundPreemptions,
      save: saveChatState,
      prepare: prepareChat,
    },
    chatSystemPrompt(),
  );
}

/**
 * The chat's older turns summarised once it has sat idle, ahead of the next question: only on the
 * charger with the app put away, as no one asked for it (a model pass on an idle phone). On the
 * battery, or with the app open, the next question compacts it after its answer instead (answer:
 * idleBefore), so nothing is lost.
 */
function scheduleIdleCompaction() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (conversation().compactReason(Date.now()) !== 'idle') return;
    void batteryState().then((b) => {
      if (memoryWorkAllowed(b.charging) && conversation().compactReason(Date.now()) === 'idle')
        compactChat('idle');
    });
  }, IDLE_COMPACT_MS + 1000);
}

/** Leaving Off the record: the next question is back in the main chat (its own chat is closed then). */
export function leaveOffTheRecord() {
  offRecordStarted = false;
  offTurns = [];
}

/** How many chats were started, or deleted: a correction on its way to an older one is dropped. */
let newChats = 0;

/** What this chat left in the app's memory beside the conversation itself; nothing saved is touched. */
function forgetChatLeftovers() {
  newChats++;
  forgetDeclinedChat();
  lastExchange = undefined;
  lastUsedPicture = false;
  lastFromView = false;
  lastLookThing = '';
  lastLookAsked = '';
  referents = [];
  lastAction = undefined;
  lastPerson = undefined;
  offRecordStarted = false;
  offTurns = [];
  rememberFound(null);
  forgetMeetingVoices();
  forgetMadeFiles();
  forgetLastAnswer();
  // The mail listed in the old chat is not what "the second one" means in a new one.
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./mailbox-tool') as typeof import('./mailbox-tool')).forgetMailList();
  } catch {
    /* no mail on this phone */
  }
  pendingQuestions.clear();
  askedBack.clear();
  closedCard.clear();
  // Its drafts, and a message read aloud in it, are no longer what a yes or "reply" means.
  forgetOffers();
  // The old chat's cards and lines (an Allow card, "Deleted 1 reminder", Listen notes) and the
  // request waiting on a card go with it; the app's own notices stay (notices.ts `app`).
  forgetChatCards();
  notices.newChat();
}

/** Delete all data: the conversation, its summary, the open drafts and the model's chat are forgotten. */
export function forgetConversation() {
  conversation().reset();
  clearChatState();
  forgetShown();
  prepareChat({ system: answerSystem(), turns: [] });
  forgetChatLeftovers();
  askedOfFile = null;
  clearRecord();
  forgetSaid();
  drafts.clear();
}

/**
 * New chat (the chat screen's menu): the model starts a fresh context. The running summary and
 * recent turns go, so neither the chat nor the request sorter's "previous exchange" carries the
 * old conversation over; memories stay (questions still search all of them) and nothing saved is
 * deleted. The chat screen shows only exchanges from [now] on.
 */
export function startNewChat(now = Date.now()) {
  const c = conversation();
  c.reset();
  shown.markAllTold();
  saveChatState(c.state);
  saveChatStart(now);
  prepareChat(chatPrompt(c.state));
  forgetChatLeftovers();
}

/**
 * Edit / Try again on the last exchange: it is taken back before the question is asked again,
 * so the one continuous chat stays consistent. Its turn leaves the conversation (the model's
 * chat starts fresh from the summary and the turns left), and its saved memory is deleted.
 */
export async function forgetLastExchange(answerText: string, momentId?: number): Promise<void> {
  const c = conversation();
  c.dropLast(answerText);
  saveChatState(c.state);
  prepareChat(chatPrompt(c.state));
  lastExchange = c.state.turns.at(-1);
  if (momentId != null) await deleteMoment(momentId);
}

/**
 * Delete any exchange (long-press → Delete). Its saved memory goes, and its turn leaves the
 * model's chat, which starts fresh from what is left. An older exchange was folded into the running
 * summary, which could still say something from it: the summary is cleared at once and written
 * again, in the background, from the other exchanges still shown that came before the held turns
 * ([shown], oldest first). Returns what happened to the summary: 'kept' (no summary involved),
 * 'rebuilt' or 'cleared' (nothing left to write it from).
 */
export async function forgetExchange(
  x: { q: string; a: string; momentIds: number[] },
  shown: { q: string; a: string; at: number }[] = [],
): Promise<'kept' | 'rebuilt' | 'cleared'> {
  const c = conversation();
  const how = c.forget(x.q, x.a);
  saveChatState(c.state);
  prepareChat(chatPrompt(c.state));
  lastExchange = c.state.turns.at(-1);
  for (const id of x.momentIds) await deleteMoment(id);
  if (how !== 'summary') return 'kept';
  const first = c.state.turns[0]?.at ?? Infinity;
  const turns = shown.filter((t) => t.at < first).map((t) => ({ q: t.q, a: t.a, at: t.at }));
  if (!turns.length) return 'cleared';
  void askLlmInBackground(summaryPrompt('', turns), null, {
    system: SUMMARY_SYSTEM,
    maxTokens: SUMMARY_MAX_TOKENS,
    pass: 'summary',
  })
    .then((r) => {
      const s = parseSummary(r.text);
      if (!s) return;
      c.rebuilt(s);
      saveChatState(c.state);
      prepareChat(chatPrompt(c.state));
    })
    .catch(() => {});
  return 'rebuilt';
}

/** Whether the camera's memory holds any picture. */
async function picturesInMemory(): Promise<boolean> {
  try {
    return await anyFramesBetween(0, Date.now());
  } catch {
    return false;
  }
}

/**
 * The chat shows another version of an answer (Try again keeps the earlier ones, chat-logic.ts
 * AnswerVersion): that version becomes the answer the model's chat and memory hold, so later
 * questions follow what is on screen. [from]: the version shown until now (undefined: a failed
 * attempt, nothing stored); [to]: the one now shown (undefined: a failed attempt, so nothing is
 * stored). Returns the saved moment that holds it now (undefined: none).
 */
export async function chooseAnswerVersion(o: {
  question: string;
  at: number;
  from?: { text: string; momentId?: number };
  to?: string;
  /** What [to] shows besides its words; 'same': it is the answer shown until now, put right. */
  shown?: Parameters<typeof rewriteExchange>[3];
}): Promise<number | undefined> {
  const c = conversation();
  if (c.swapAnswer(o.question, o.from?.text, o.to, o.at)) {
    saveChatState(c.state);
    prepareChat(chatPrompt(c.state));
    lastExchange = c.state.turns.at(-1);
  }
  const id = o.from?.momentId;
  if (id != null) {
    if (o.to === undefined) {
      await deleteMoment(id);
      return undefined;
    }
    await rewriteExchange(id, o.question, o.to, o.shown);
    return id;
  }
  // Shown until now: a failed attempt (nothing saved), so the chosen answer is saved again.
  if (o.from || o.to === undefined) return undefined;
  const kept = o.shown === 'same' ? undefined : o.shown;
  return rememberExchange(o.question, o.to, o.at, kept?.card, kept?.shown);
}

/** The Approve card for Online lookup ("Just this once" / "Always allow online"); what to tap. */
function offerOnline(question: string): string {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { offerBlockedSetting } = require('./app-settings') as typeof import('./app-settings');
  /* eslint-enable @typescript-eslint/no-require-imports */
  return offerBlockedSetting('online_lookup', question);
}

/** The chat's last message read as from a person at risk: also after a restart, from its reply. */
const riskBefore = (): string | undefined => {
  const lately = riskLately();
  if (lately !== undefined || getSettings().offTheRecord) return lately;
  const last = conversation().state.turns.at(-1);
  return isSupportReply(last?.a) ? last?.q : undefined;
};

/**
 * The request being answered is marked while it runs (continue-request.ts), so a tool that needs
 * a permission first can ask on a card and have the same request asked again after Allow.
 */
export async function answer(...args: Parameters<typeof answerRequest>): Promise<AnswerResult> {
  const [question, photoNow, , opts] = args;
  if (opts?.routed) return answerRequest(...args);
  // The person spoke while an event counted down: it waits for their OK from here on. Not a part
  // of a longer request, whose earlier part may have made the event a moment ago.
  if (!opts?.routine && !opts?.part && !opts?.agentStep && !opts?.inTask && !opts?.callerSaves)
    holdWaitingDraft();
  // The chat comes first: a task step running now ends before this starts (chat-priority.ts), and
  // the wait says so when it is more than a second. A step of a request is never made to wait.
  // A step of a task (a part run as a request of its own) holds a step slot: it never waits for
  // itself behind the chat's gate.
  const counted = !opts?.agentStep && !opts?.inTask;
  if (counted) {
    const off = onChatWait((waiting, switching) => {
      if (waiting)
        opts?.onStatus?.(
          switching ? t('Switching to your chat…') : t('Finishing a task step, then answering…'),
        );
    });
    try {
      const waited = await chatEntry();
      if (waited > 0) console.log(`[task] chat waited ${waited} ms for a task step`);
    } finally {
      off();
    }
  }
  // A card a task's step asks for does not run the request again in the chat after the tap: the
  // task is run again from its Tasks list instead (tasks.ts).
  beginRequest(
    question,
    !photoNow &&
      !opts?.routine &&
      !opts?.attached &&
      !opts?.callerSaves &&
      !opts?.agentStep &&
      !opts?.inTask &&
      !taskContext(),
  );
  // A one-off "Just this once" given for this question opens for this request only.
  beginOnlineOnce(opts?.asked ?? question);
  // What the user allows for this request ends with it; a photo sent with it is theirs to share.
  beginApprovalRequest([photoNow], opts?.routine ? null : question);
  const offers = lastOffer();
  const seq = recordSeq;
  // Declined, nothing leaves the phone for it from then on, on any path (outward-gate.ts).
  const gate = beginGate(question, !opts?.routine);
  // Read for a person at risk before anything else reads it, and before anything can leave the phone
  // for it, whatever path it takes. Not a step or a part: the whole request was read.
  awaitRisk(gate);
  try {
    let harm: Harm | undefined;
    let alone = false;
    if (opts?.part || opts?.agentStep || opts?.inTask) riskAnswered(gate, 'no');
    else {
      // It waits behind the sorter's prompt while that is read in: said, with how long.
      const wait =
        typeof sorterWaitMs === 'function' ? sorterWaitMs(!!getSettings().smartHome) : null;
      if (wait != null || harmUnread()) opts?.onStatus?.(gettingReadyLine(wait ?? undefined));
      // With what the chat said last: "the second one" is nothing to worry about after a list.
      const said = getSettings().offTheRecord ? undefined : conversation().state.turns.at(-1)?.a;
      const before = riskBefore();
      harm = await readRisk(question, before, said, !!getSettings().smartHome);
      const atRisk = harm === 'risk' || harm === 'unsure';
      if (!atRisk) {
        riskAnswered(gate, harm && 'no');
        // It has left what was said: read as itself from here on, and after a few such the chat too.
        if (harm && before !== undefined) {
          leftRisk();
          alone = true;
        }
      }
      // Pasted, it is no one's own words: the look decides, and nothing leaves for it.
      else if (isLongInput(question)) riskAnswered(gate, null);
      else barRisk(question, gate);
      if (atRisk) console.log('[gate] a person at risk: nothing leaves the phone');
      if (!harm) console.log('[gate] not read for a risk: nothing leaves the phone');
    }
    const read = harm === undefined ? {} : { harm, alone };
    let r = await answerRequest(question, photoNow, args[2], { ...opts, ...read });
    // Nothing to do with the attached file: sorted and answered as it would be without it (its
    // follow-ups, a sum, a look-up). The file stays attached.
    if (r.elsewhere)
      r = await answerRequest(question, photoNow, args[2], {
        ...opts,
        ...read,
        attached: undefined,
        fileMatches: undefined,
        fileGist: undefined,
      });
    else if (r.notTool) askedOfFile = { q: question, seq: recordSeq };
    // A reply that asks something back is now what a yes is for, not an older draft or card.
    if (!opts?.dryActions && lastOffer() === offers && asksBack(r.text)) noteOffer();
    return keptResult(
      await keepToolReply(gate.barred || gate.risk ? withNoWayOut(r) : r, question, opts),
      question,
      opts,
      seq,
    );
  } finally {
    endGate(gate);
    if (counted) chatEnd();
    endRequest();
    endApprovalRequest();
    // Online stayed off: said once, briefly, when the one-off grant was used.
    if (endOnlineOnce())
      notices.post({ key: 'online-once', kind: 'info', text: ONLINE_ONCE_LINE, fadeMs: 8000 });
  }
}

/**
 * The last question answered from the attached file, and the count of the chat's records then: the
 * file's answers are not turns of the chat, so while nothing was recorded since, this was the last
 * thing said ("and who signs it?").
 */
let askedOfFile: { q: string; seq: number } | null = null;

/** A declined request's result with every offer to go out taken off it: links, a search, sources. */
const withNoWayOut = (r: AnswerResult): AnswerResult => ({
  ...r,
  web: undefined,
  webQuery: undefined,
  webLink: undefined,
  browserQuery: undefined,
  openBrowser: undefined,
  waitingOnline: undefined,
});

/**
 * Whatever answer the user was given and no path recorded on its own (a report, a page or file
 * read, a recap, a translation, a card, a result of a split part) is recorded here through
 * [recordExchange], so no answer leaves the next request without its context. [seq]: the count of
 * records when the request began; one that recorded something itself is left as it is (never twice).
 * A plan step or a task's step is read at its end, a request split in parts or planned is read part
 * by part, and a routine, a stopped or an empty answer keeps nothing.
 */
function keptResult(
  r: AnswerResult,
  question: string,
  opts: Parameters<typeof answerRequest>[3],
  seq: number,
): AnswerResult {
  noteRecord(opts?.routine ? null : recordOf(r, question, Date.now()));
  const off = opts?.offTheRecord ?? getSettings().offTheRecord ?? false;
  if (
    recordSeq !== seq ||
    opts?.routine ||
    opts?.agentStep ||
    opts?.inTask ||
    r.parts ||
    r.task ||
    r.notTool ||
    r.notKept ||
    r.notAddressed ||
    r.waitingOnline ||
    !r.text.trim()
  )
    return r;
  // Stopped or talked over: what was said so far stays in the chat, marked as cut off there.
  if (answerStopped()) {
    if (!off && !r.local)
      recordExchange({
        q: question,
        a: cutOffAnswer(r.text),
        offRecord: off,
        chat: true,
        stopped: true,
      });
    return r;
  }
  recordExchange({ q: question, a: r.text, offRecord: off, chat: !r.local, photo: r.usedPhoto });
  return r;
}

/**
 * What a tool answered (a card, an alarm set, a translation, a quiet status line) is kept like any
 * answer, with what it showed besides its words, so the chat shows it again after a restart: the
 * one continuous chat loses no exchange. A draft card is kept in its last state (actions.ts).
 * Replies the model wrote save themselves (their [momentId] is set).
 */
async function keepToolReply(
  r: AnswerResult,
  question: string,
  opts: Parameters<typeof answerRequest>[3],
): Promise<AnswerResult> {
  const off = opts?.offTheRecord ?? getSettings().offTheRecord ?? false;
  if (
    !r.local ||
    r.momentId != null ||
    r.notTool ||
    r.notAddressed ||
    (!r.text.trim() && !r.quiet) ||
    off ||
    opts?.callerSaves ||
    opts?.routine ||
    opts?.dryActions ||
    answerStopped()
  )
    return r;
  const draft = r.draftId ? drafts.get(r.draftId) : undefined;
  const shown: Shown = {
    ...(r.quiet ? { quiet: true } : {}),
    ...(draft ? { draft } : {}),
    ...(r.link ? { link: r.link } : {}),
    ...(r.links?.length ? { links: r.links } : {}),
    ...(r.media?.length ? { media: r.media } : {}),
  };
  const id = await rememberExchange(
    opts?.asked ?? question,
    r.text,
    undefined,
    r.card,
    Object.keys(shown).length ? shown : undefined,
  ).catch(() => undefined);
  if (id == null) return r;
  if (r.draftId) keepDraftAt(r.draftId, id);
  return { ...r, momentId: id };
}

/**
 * A request that held several things: each part is answered in order as a request of its own
 * (its own sorter, card, confirmation and permission prompt; multi-run.ts). [onText] gets the
 * part being written, alone; the result's text is all parts together.
 */
async function answerParts(
  parts: string[],
  onText: (full: string) => void,
  opts: Parameters<typeof answerRequest>[3],
  /** The chat's last exchange, when the model said the whole request replies to it. */
  before?: { q: string; a: string },
): Promise<AnswerResult> {
  const t0 = Date.now();
  const answerPart = (q: string, i: number, previous?: { q: string; a: string }) =>
    answer(q, null, onText, {
      ...opts,
      part: { previous },
      onWebOffer: opts?.onPartWebOffer ? () => opts.onPartWebOffer?.(i, q) : undefined,
      onCorrected: opts?.onPartCorrected
        ? (text, line) => opts.onPartCorrected?.(i, text, line)
        : undefined,
    });
  const outcomes = await runParts<AnswerResult>(parts, {
    before,
    run: async (q, i, previous) => {
      // Where the time of a request with several things goes: the split (logged where it is
      // made), then each part's own total (its sorter and argument lines are logged as usual).
      const p0 = Date.now();
      const r = await answerPart(q, i, previous);
      console.log(`[multi] part ${i + 1} of ${parts.length} done in ${Date.now() - p0} ms`);
      return r;
    },
    begin: opts?.onPart,
    end: opts?.onPartDone,
    stopped: answerStopped,
    cards: cardsAsked,
    failed: (q, e) => {
      console.log(`[multi] a part failed: ${errorLabel(e)}`);
      return {
        text: partFailedText(q),
        usedPhoto: null,
        sources: [],
        ms: 0,
        ttftMs: 0,
        local: true,
      };
    },
  });
  console.log(`[multi] ${outcomes.map((o) => o.state).join(', ')}`);
  return {
    text: partsText(outcomes),
    usedPhoto: null,
    sources: [],
    ms: Date.now() - t0,
    ttftMs: outcomes[0]?.result?.ttftMs ?? 0,
    // The last draft read back is the one waiting for "yes" (actions.ts beginReadBack).
    readBackId: outcomes.findLast((o) => o.result?.readBackId)?.result?.readBackId,
    parts: outcomes,
  };
}

/** Whether compound requests go to the background (tasks.ts); off in a test that wants the loop in place. */
let onlyTasks = true;
export function setTasksOn(on: boolean) {
  onlyTasks = on;
}

let askedNotify = false;
/** Once per run, with the first handoff: the notification permission, if tasks may notify. */
function askTaskNotifications() {
  if (askedNotify || getSettings().taskNotify === false) return;
  askedNotify = true;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  void (require('./followup-notify') as typeof import('./followup-notify'))
    .askNotificationPermission()
    .catch(() => {});
}

/**
 * Hands a request to a background task and says so in one short line with its name and an
 * estimate from this phone's measured step times. [plan] is the first step(s) the model wrote;
 * the planner writes the rest, one at a time, as the task runs.
 */
async function handOffTask(
  plan: PlanStep[],
  question: string,
  photoNow: string | null,
  guess: string[],
  opts: Parameters<typeof answerRequest>[3],
  onText: (full: string) => void,
  /** Every step is in [plan]: no planner pass after them. */
  single = false,
): Promise<AnswerResult> {
  const task = await startTask({
    request: question,
    plan,
    sent: photoNow ? 'photo' : null,
    photo: photoNow,
    guess,
    offRecord: opts?.offTheRecord ?? getSettings().offTheRecord ?? false,
    single,
  });
  const line = handoffLine(task.name, task.estimateMs);
  askTaskNotifications();
  console.log(`[task] handed off: ${plan.length} first step(s), estimate ${task.estimateMs} ms`);
  onText(line);
  return {
    ...blankAnswer(line),
    task: { id: task.id, name: task.name },
  };
}

// The seam tasks.ts runs through: this app's tools and model; the planner, the judge, the name.
setStepBlockedProbe(approvalWaiting);
setNotifyDeps({
  front: () => AppState.currentState === 'active',
  on: () => getSettings().taskNotify !== false,
  send: async (title, body) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const N = require('expo-notifications') as typeof import('expo-notifications');
    if (!(await N.getPermissionsAsync()).granted) return;
    if (Platform.OS === 'android')
      await N.setNotificationChannelAsync('tasks', {
        name: 'Tasks',
        importance: N.AndroidImportance.DEFAULT,
      });
    await N.scheduleNotificationAsync({
      content: { title, body },
      trigger: Platform.OS === 'android' ? { channelId: 'tasks' } : null,
    });
  },
});
setTaskHost({
  cancel: () => SidekickNative.llmCancel(),
  kept: (task, o, request) => void recordStepOutcome(o, request, task.offRecord),
  runStep: (step, request, input) => {
    const ctx = taskContext();
    const off = (ctx && taskById(ctx.id)?.offRecord) ?? false;
    // A step of a task is never spoken and never asks the chat to run it again.
    return execAgentStep(
      step,
      request,
      input,
      { offTheRecord: off, spoken: false, whole: ctx ? taskById(ctx.id)?.request : undefined },
      () => {},
      input.previous,
    );
  },
  next: async (task, done) => (await continueSteps(task.request, task.sent, task.guess, done)).step,
  judge: judgeStep,
  name: async (request) => await askLlmSide(namePrompt(request), NAME_SYSTEM, 24),
  width: async () => {
    const profile = readDeviceProfile();
    const power = await batteryState();
    const { n, reason } = decideParallel({
      engineParallel: ENGINE_PARALLEL_CHATS,
      tier: speedTier(profile),
      ramMb: profile.ramMb,
      thermal: thermalLevel(),
      batteryLevel: power.batteryLevel,
      charging: power.charging,
      lowPower: power.lowPowerMode,
    });
    console.log(`[task] width ${n}: ${reason}`);
    return n;
  },
  cards: cardsAsked,
  approvals: () => tapsAsked() - cardsAsked(),
  waitingOnTap: approvalWaiting,
  draftOpen: (id) => drafts.get(id)?.status === 'draft',
  onDrafts: (cb) => drafts.subscribe(cb),
});

// Deep research as a background task: the model's research (deep) becomes a one-step task whose
// step runs the report in place (deep-handoff.ts). Chat stays free; the done line and the
// notification come from the task system. The step's own pass of the research tool is read as deep
// (mine) so it is not downgraded if the model sets deep off the second time.
const deepTasks = new Set<string>();
setDeepHandoff({
  inTask: () => taskContext() !== null,
  mine: () => {
    const c = taskContext();
    return !!c && deepTasks.has(c.id);
  },
  start: async ({ question, topic, offTheRecord }) => {
    const task = await startTask({
      request: question,
      plan: [{ tool: 'research', do: topic }],
      single: true,
      offRecord: offTheRecord,
      notify: true,
    });
    deepTasks.add(task.id);
    askTaskNotifications();
    return {
      id: task.id,
      name: task.name,
      estimateMs: Math.max(task.estimateMs, DEEP_ESTIMATE_MS),
    };
  },
});
setDeepStepSink((label, at, of) => {
  const c = taskContext();
  if (c) setStepLabel(c.id, 1, label, at, of);
});

// A scan of the camera's frames (engine/ambient.ts) is a one-step task whose step runs the scan in
// place, with "Looked at 12 of 40" as its count.
const ambientTasks = new Set<string>();
setAmbientHandoff({
  inTask: () => taskContext() !== null,
  start: async (question) => {
    const task = await startTask({
      request: question,
      plan: [{ tool: 'look', do: question }],
      single: true,
      notify: true,
    });
    ambientTasks.add(task.id);
    askTaskNotifications();
    return { id: task.id, name: task.name, estimateMs: Math.max(task.estimateMs, 60_000) };
  },
  step: (label, at, of) => {
    const c = taskContext();
    if (c) setStepLabel(c.id, 1, label, at, of);
  },
});

const blankAnswer = (text: string): AnswerResult => ({
  text,
  usedPhoto: null,
  sources: [],
  ms: 0,
  ttftMs: 0,
  local: true,
});

/**
 * One step (or one item of it) of a compound request, as the app would run a request of its own:
 * the model's "ask" step in a chat of its own, any other tool through the usual answer path (its
 * argument step, card, confirmation and permission prompt). Shared by the request answered in
 * place (answerAgent) and by a background task (tasks.ts), which is why the options come in.
 */
async function execAgentStep(
  step: PlanStep,
  request: string,
  input: { items: Item[]; n: number; at: number },
  opts: Parameters<typeof answerRequest>[3],
  onText: (full: string) => void,
  previous?: { q: string; a: string },
): Promise<{ result: { text: string; items: Item[] }; raw: AnswerResult }> {
  const p0 = Date.now();
  let r: AnswerResult;
  if (step.tool === PART_TOOL) {
    // One part of a request that held several things: a request of its own (sorted, filled and
    // confirmed as any), given what the part before it said.
    r = await answer(step.do, null, onText, { ...opts, part: { previous }, inTask: true });
  } else if (step.tool === ASK_TOOL) {
    const text = await askStep(request, input.items, onText, opts?.whole);
    // The picture it looked at rides on the result: the step's end keeps it (recordStepEnd).
    const seen = input.items.find((i) => i.kind === 'photo' && i.path)?.path ?? null;
    r = {
      ...blankAnswer(text),
      usedPhoto: seen,
      items: step.list ? linesAsItems(text) : undefined,
    };
  } else {
    r = await answer(request, null, onText, {
      ...opts,
      part: { previous },
      agentStep: { tool: step.tool, items: input.items },
    });
  }
  console.log(`[agent] step ${input.n}.${input.at} (${step.tool}) in ${Date.now() - p0} ms`);
  const items =
    r.items ??
    (r.media ?? []).flatMap((m) =>
      m.kind === 'photo' && m.path
        ? [{ kind: 'photo' as const, text: '', path: m.path, name: m.path.split('/').pop() }]
        : [],
    );
  return { result: { text: r.text, items }, raw: r };
}

/**
 * A plan step that ended (in the chat or in a background task), kept once through [recordExchange]:
 * an "ask" step is a model answer (a chat turn, its photo and memory, so "how did you know that?"
 * and "the guitar, I meant" find it; its scratch chat is gone), any other step is what "that" and
 * "it" can mean. Called when the step has ended, never per attempt, so a step stopped for the
 * chat and run again is recorded once.
 */
export async function recordStepEnd(x: {
  tool: string;
  request: string;
  text: string;
  photos: string[];
  seen?: string | null;
  offRecord: boolean;
  /** An "each" or list step: its items are the result, there is no one answer to keep. */
  many?: boolean;
}): Promise<void> {
  if (x.tool === ASK_TOOL) {
    if (x.many || !x.text.trim() || x.offRecord || answerStopped()) return;
    recordExchange({ q: x.request, a: x.text, offRecord: false, chat: true, photo: x.seen });
    await rememberKept(x.request, x.text, x.seen).catch(() => {});
    return;
  }
  recordExchange({
    q: x.request,
    a: x.photos.length ? `${x.photos.length} photo(s): ${x.text}` : x.text,
    offRecord: x.offRecord,
    kind: x.photos.length ? 'photo' : x.tool,
    photo: x.photos[0],
  });
}

/**
 * A request that takes several steps where a step uses what an earlier one found (agent-logic.ts):
 * each step runs as a request of its own (its own argument step, card, confirmation and
 * permission prompt), given the earlier steps' words and the photos and files they found. A
 * message or email still waits on its card for the user's yes. [onText] gets the step being
 * written, alone.
 */
async function answerAgent(
  plan: PlanStep[],
  photoNow: string | null,
  onText: (full: string) => void,
  opts: Parameters<typeof answerRequest>[3],
  before?: { q: string; a: string },
  /** One step at a time: what the next step is, given what the steps so far gave. */
  more?: (done: Done[]) => Promise<PlanStep | null>,
  /** How many things the request asks for (agent-run.ts). */
  errandParts?: number,
  /** The request as the person wrote it (its language is the answers'). */
  whole?: string,
): Promise<AnswerResult> {
  const t0 = Date.now();
  const sent: Item | null = photoNow
    ? { kind: 'photo', text: 'the photo sent with the request', path: photoNow, name: 'photo' }
    : null;
  const blank = (text: string): AnswerResult => ({
    text,
    usedPhoto: null,
    sources: [],
    ms: 0,
    ttftMs: 0,
    local: true,
  });
  const requests: string[] = [];
  // How many photos are read at once is the phone's call now (agent-concurrency.ts).
  const profile = readDeviceProfile();
  const power = await batteryState();
  const width = new Width(
    () => ({
      engineParallel: ENGINE_PARALLEL_CHATS,
      tier: speedTier(profile),
      ramMb: profile.ramMb,
      thermal: thermalLevel(),
      batteryLevel: power.batteryLevel,
      charging: power.charging,
      lowPower: power.lowPowerMode,
    }),
    (n, why) => console.log(`[agent] parallel ${n}: ${why}`),
  );
  const outcomes = await runPlan<AnswerResult>(plan, {
    sent,
    parts: errandParts,
    width,
    stopped: answerStopped,
    cards: cardsAsked,
    judge: judgeStep,
    next: more
      ? (done) =>
          more(
            done.map((x) => ({
              step: x.step,
              text: x.result?.text ?? '',
              items: x.result?.items ?? [],
              state: x.state,
            })),
          )
      : undefined,
    begin: (n, of, _step, request) => {
      requests[n] = request;
      opts?.onPart?.(n - 1, of, request);
    },
    progress: (n, at, of) => opts?.onStatus?.(of > 1 ? `Step ${n}: ${at} of ${of}…` : `Step ${n}…`),
    failed: (_s, e) => console.log(`[agent] a step failed: ${errorLabel(e)}`),
    end: (x) => {
      opts?.onPartDone?.(x.n - 1, partOutcome(x, requests[x.n] ?? x.step.do, blank));
      // What a step found is what "that" and "the latest" can mean in the next request.
      if (x.state !== 'done' && x.state !== 'waiting') return;
      void recordStepOutcome(x, requests[x.n] ?? x.step.do, opts?.offTheRecord);
    },
    exec: (step, request, input) =>
      execAgentStep(
        step,
        request,
        input,
        whole ? { ...opts, whole } : opts,
        onText,
        input.previous ?? before,
      ),
  });
  console.log(`[agent] ${outcomes.map((o) => o.state).join(', ')}`);
  const parts = outcomes.map((x) => partOutcome(x, requests[x.n] ?? x.step.do, blank));
  const stopLine = haltedText(outcomes);
  const lines = [...parts.map((p) => p.result?.text.trim() ?? ''), stopLine].filter(Boolean);
  return {
    ...blank(lines.join('\n')),
    ms: Date.now() - t0,
    ttftMs: parts[0]?.result?.ttftMs ?? 0,
    readBackId: parts.findLast((p) => p.result?.readBackId)?.result?.readBackId,
    parts,
  };
}

/** The step's end ([recordStepEnd]) from what the plan run gave. */
export function recordStepOutcome(
  x: StepOutcome<unknown>,
  request: string,
  offTheRecord?: boolean,
): Promise<void> {
  const raw = x.raw?.[0] as AnswerResult | undefined;
  return recordStepEnd({
    tool: x.step.tool,
    request,
    text: x.result?.text ?? '',
    photos: (x.result?.items ?? []).filter((i) => i.kind === 'photo' && i.path).map((i) => i.path!),
    seen: raw?.usedPhoto ?? null,
    offRecord: offTheRecord ?? getSettings().offTheRecord ?? false,
    many: x.step.each !== undefined || !!x.step.list,
  });
}

/** A plan step's end as the chat's part (its bubble): state and the step's own result. */
function partOutcome(
  x: StepOutcome<AnswerResult>,
  request: string,
  blank: (text: string) => AnswerResult,
): PartOutcome<AnswerResult> {
  const raw = x.raw?.at(-1);
  const state =
    x.state === 'done' || x.state === 'skipped' || x.state === 'blocked'
      ? 'done'
      : x.state === 'waiting' || x.state === 'failed' || x.state === 'stopped'
        ? x.state
        : 'done';
  const text =
    x.state === 'skipped'
      ? 'Not needed: that was not the case.'
      : x.state === 'failed'
        ? partFailedText(request)
        : (x.result?.text ?? raw?.text ?? '');
  return {
    question: request,
    state,
    ...(x.state === 'stopped' && !text ? {} : { result: { ...(raw ?? blank(text)), text } }),
  };
}

async function answerRequest(
  question: string,
  photoNow: string | null,
  onText: (full: string) => void,
  /**
   * The chat is always continuous (keepHistory is ignored, kept for older callers). offTheRecord:
   * uses memories but saves nothing, in its own chat (default: the Off the record setting).
   */
  opts?: {
    keepHistory?: boolean;
    offTheRecord?: boolean;
    spoken?: boolean;
    /** Progress lines as each step starts: searching memory, looking at frames, online. */
    onStatus?: (line: string) => void;
    /** The recalled clip or photo, shown as soon as it is found (before the answer). */
    onFound?: (media: ChatMedia[]) => void;
    /**
     * The note from memory the answer was drawn from (the model says which, after the answer is
     * shown): the chat puts it under the answer as a source line that opens.
     */
    onSource?: (source: AnswerSource, note: GivenNote) => void;
    /** Run by a routine (routines.ts): no new routines from it, and drafts wait for a tap. */
    routine?: boolean;
    /** Re-run of a request the tool router rewrote: rules only, no second routing pass. */
    routed?: boolean;
    /** With routed: the request as the user asked it (kept when a setting it needs is off). */
    asked?: string;
    /**
     * With routed: [asked] is advice that depends on the forecast the words are for: the forecast
     * is what the answer is written from (forecast-advice.ts).
     */
    advice?: boolean;
    /** With routed: rows already read for this question; it is answered in words from them. */
    rows?: { data: string; web: WebSource[] };
    /** With routed: a repeat's end the argument step gave (ms), for a repeating reminder. */
    until?: number;
    /** The reminder a card showed and the person said OK to: kept as it is. */
    set?: import('./reminder-set').ReminderSet;
    /**
     * With routed: the answer is the content of a file being made (save_as with new content).
     * The shape the file's kind needs is said after the request, to the model only; no rule
     * reads the request (it was the user's own words, already sorted to save_as).
     */
    fileShape?: string;
    /** A question kept until back online (online-queue.ts): look it up whatever the rules say. */
    forceLookup?: boolean;
    /** What the harm check said of the message (answer sets it, before this runs). */
    harm?: Harm;
    /** It has left what a person at risk said before: not read beside it (decide.ts alone). */
    alone?: boolean;
    /**
     * The caller saves the exchange in memory itself (the online queue, which saves every answer
     * it gets the same way): not saved here, so it isn't kept twice.
     */
    callerSaves?: boolean;
    /** Dev answers bench: a routed action is reported, never done (no draft, timer or reminder). */
    dryActions?: boolean;
    /** The answer will be read out: plain sentences, no lists or tables. */
    voiceAnswer?: boolean;
    /**
     * The answer couldn't give the facts asked for (the model checks after the answer is shown):
     * with Online off, the "Search the web" link under it; with Online on, the in-app search
     * window opens on [query] (the lookup's words, when one ran; else worked out from the
     * question). docs/decisions/0018.
     */
    onWebOffer?: (o?: { query?: string }) => void;
    /**
     * An answer already shown claimed an action no tool made: the answer with the correction
     * under it (done-claim.ts), for its bubble, and that correction alone, for the voice. Also stored in the chat and memory by then.
     */
    onCorrected?: (text: string, line: string) => void;
    /**
     * A file is attached in the chat: only the tool choice runs here, so "turn off spoken answers"
     * still changes the setting; anything else comes back as `notTool` for the caller to answer
     * about the file.
     */
    attached?: boolean;
    /**
     * The attachment is sent with this message (not one kept from before): the request is about
     * it, never answered from memory instead (build 32 / emulator: "Which of these two images is
     * nicer to post?" with two photos sent was sorted as memory and answered "Please provide the
     * images").
     */
    attachedNow?: boolean;
    /**
     * With [attached]: the file's parts that best match a question (labelled, with its times),
     * for a question answered from memory while the file is attached (shared-doc-logic.ts).
     */
    fileMatches?: (question: string) => string;
    /**
     * With [attached]: a little of the file to read a question against (shared-doc-logic.ts
     * fileGist). Without it every question is about the file.
     */
    fileGist?: (question: string) => DockedGist | null;
    /** The attached file itself, if it is kept: what "send this" attaches (share.ts). */
    attachedFile?: { path: string; name: string };
    /**
     * One part of a request that held several things (answerParts): never split again, and read
     * after the part before it ([previous], with its result) instead of the chat's last exchange.
     */
    part?: { previous?: { q: string; a: string } };
    /**
     * One step of a compound request's plan (agent-run.ts): the tool is the plan's, so no sorter
     * runs; [items] are the photos and files earlier steps found, for a message or email to carry.
     */
    agentStep?: { tool: string; items: Item[] };
    /** Run by a task as one of its steps (not a chat answer): the chat gate does not apply. */
    inTask?: boolean;
    /**
     * The whole request this is a part or a step of, as the person wrote it: the answer is in its
     * language when the part's own words (the planner's) give none (written-language.ts).
     */
    whole?: string;
    /** A request that held several things: a part starts (the chat opens its own bubble). */
    onPart?: (index: number, of: number, question: string) => void;
    /** That part has ended, with its result. */
    onPartDone?: (index: number, outcome: PartOutcome<AnswerResult>) => void;
    /** [onWebOffer] for one part. */
    onPartWebOffer?: (index: number, question: string) => void;
    /** [onCorrected] for one part. */
    onPartCorrected?: (index: number, text: string, line: string) => void;
    /**
     * Where the user asked from, for the answer only (never shown, never sorted): "Asked in
     * Settings › Camera & audio, about the “Keep video for” setting." (the Ask about this sheet).
     */
    where?: string;
    /**
     * The registry setting it was asked about ("Ask about this" on a setting): that setting's
     * facts go into the answer whatever the sorter chose.
     */
    setting?: string;
    /**
     * The microphone heard it with Sidekick's name (the wake word): the whole line and whose voice
     * it was in, for the sorter, which may say it was not said to Sidekick (notAddressed).
     */
    heard?: Heard;
  },
): Promise<AnswerResult> {
  // Where a camera answer's time goes (answer-stages.ts): one line at its end.
  const stages = new AnswerStages();
  onText = trackAnswer(onText); // "repeat that"
  const status = opts?.onStatus ?? (() => {});
  // The sorter's prompt is being read in (once after an install or an update, or soon after a
  // start): every pass of this request waits behind that read, the ones before it is sorted too
  // (the time words' pass), and the chat showed a bare "Thinking…" for all of it (Pixel 5,
  // 22 Dec: a timer asked at once after a start, about 50 s). Said first, with about how long.
  const waitAtStart =
    opts?.routed || opts?.part || typeof sorterWaitMs !== 'function'
      ? null
      : sorterWaitMs(!!getSettings().smartHome);
  if (waitAtStart != null) status(gettingReadyLine(waitAtStart));
  // The tool that ran for this request: its own name is what the recent list keeps for the
  // action, with the way back (undo-logic.ts), instead of a bare "result".
  let ranToolName: string | undefined;
  const noteAction = (q: string, a: string) => {
    recordReply(q, a);
    recordExchange({
      q,
      a,
      offRecord,
      routine: !!opts?.routine,
      ...(ranToolName ? { kind: ranToolName } : {}),
    });
  };
  const done = (
    text: string,
    link?: AnswerResult['link'],
    card?: ResultCard,
    links?: AnswerResult['links'],
  ): AnswerResult => {
    // Whatever local path got here, the bubble is never empty (answer-check.ts neverBlank).
    const shown = neverBlank(text, answerStopped());
    if (!opts?.routine && !opts?.agentStep && !opts?.inTask) noteAction(question, shown);
    onText(shown);
    return {
      text: shown,
      usedPhoto: null,
      sources: [],
      ms: 0,
      ttftMs: 0,
      local: true,
      link,
      card,
      links,
    };
  };
  if (!opts?.routed) forgetRanges();
  const offRecord = opts?.offTheRecord ?? getSettings().offTheRecord ?? false;
  if (!offRecord) offRecordStarted = false;
  const saveHere = !offRecord && !opts?.callerSaves;
  /** The reply to a person who may be at risk, shown whole at once and kept like every answer. */
  const supportAnswer = async (unsure = false): Promise<AnswerResult> => {
    const conv = conversation();
    const turns = offRecord ? [] : conv.state.turns;
    const text = supportReply({
      lang: await supportLanguage(
        opts?.whole ?? question,
        currentLanguage(),
        async (p, system, maxTokens) =>
          (await askLlm(p, null, () => {}, { system, maxTokens, scratch: true })).text,
        turns.map((x) => x.q).reverse(),
      ),
      country: currentRegion().country,
      last: offRecord ? offTurns.at(-1)?.text : turns.at(-1)?.a,
      unsure,
    });
    // The chat's next message is read with this one in mind, and nothing leaves for these words.
    barRisk(question);
    onText(text);
    if (unsure) console.log('[ask] perhaps a quiet goodbye: asked how they are, no answer pass');
    else console.log('[ask] a person who may be at risk: the app’s own reply, no answer pass');
    if (offRecord)
      offTurns = [
        ...offTurns,
        { role: 'user' as const, text: questionPart(question, new Date()) },
        { role: 'model' as const, text },
      ].slice(-OFF_TURNS_KEPT * 2);
    recordExchange({
      q: question,
      a: text,
      offRecord,
      chat: true,
      photo: photoNow,
      routine: !!opts?.routine,
      noReferent: !!opts?.agentStep || !!opts?.inTask,
    });
    // The model's chat never saw this exchange: the next question starts it again with the turns
    // kept, this one among them.
    if (offRecord) offRecordStarted = false;
    else conv.restart();
    const momentId = saveHere
      ? await rememberKept(question, text, photoNow).catch(() => undefined)
      : undefined;
    return {
      text,
      usedPhoto: photoNow,
      sources: [],
      ms: 0,
      ttftMs: 0,
      momentId: momentId ?? undefined,
    };
  };
  // Read as a person at risk: answered at once, before the sorter, a card, a file or a tool. Talk the
  // microphone overheard is first told apart from what is said to Sidekick (decide.ts ignore).
  const atRisk = (opts?.harm === 'risk' || opts?.harm === 'unsure') && !isLongInput(question);
  if (atRisk && !opts?.heard) return supportAnswer(opts?.harm === 'unsure');
  // The request that waited for a setting, handed back now it is on (pending-request.ts):
  // straight to the tool's handler with the words the router wrote the first time. Before
  // this the weather after Approve sorted and filled the request again (18 s, Pixel).
  const keptAdvice = pendingRequests.adviceFor(question);
  const keptRoute =
    opts?.routed || opts?.routine || opts?.part || photoNow || opts?.attached
      ? null
      : pendingRequests.routedFor(question);
  if (keptRoute) {
    console.log('[decide] carried on with the request kept for the setting');
    return answer(keptRoute, null, onText, {
      ...opts,
      routed: true,
      asked: question,
      ...(keptAdvice ? { advice: true } : {}),
    });
  }
  // Time words a fixed reader can't parse ("over Christmas"): the model gives the span once, and
  // search, recall, recaps and location all use it (tools.ts).
  if (!photoNow && !opts?.routed) await resolveTimeWithModel([question]).catch(() => null);
  // Plan cards and replies from tools: read-back, countdown, the card in the chat.
  const finishPlan = (plan: PlannedAction): AnswerResult => {
    const draftId = plan.kind === 'draft' ? plan.draft.id : undefined;
    // Driving-style read-back: "Text to Sam: I'm running late. Send it?" then the countdown.
    let readBackId = plan.kind === 'reply' ? plan.readBackId : undefined;
    // A routine's draft waits for the tap (no countdown below).
    let text =
      plan.kind === 'reply'
        ? plan.text
        : plan.again
          ? `${plan.again} ${draftSummary(plan.draft, 'ask')}`
          : draftSummary(plan.draft, opts?.routine ? 'ask' : undefined);
    const photoCard = plan.kind === 'draft' && plan.draft.kind === 'lens';
    const again = plan.kind === 'draft' && !!plan.again;
    if (draftId && !photoCard && !again && !opts?.routine && readBackOn(!!opts?.spoken)) {
      const said = beginReadBack(draftId);
      if (said) [text, readBackId] = [said, draftId];
    }
    // A task never sends on a timer: its drafts wait for the user's tap, whatever the setting.
    if (
      draftId &&
      !readBackId &&
      !again &&
      !opts?.routine &&
      !opts?.agentStep &&
      !opts?.inTask &&
      !taskContext()
    )
      autoSend(draftId);
    if (!opts?.routine && !opts?.agentStep && !opts?.inTask) noteAction(question, text);
    onText(text);
    return {
      text,
      usedPhoto: null,
      sources: [],
      ms: 0,
      ttftMs: 0,
      local: true,
      draftId,
      readBackId,
      browserQuery: plan.kind === 'reply' ? plan.browserQuery : undefined,
      openBrowser: plan.kind === 'reply' ? plan.openBrowser : undefined,
      links: plan.kind === 'reply' ? plan.links : undefined,
      card: plan.kind === 'reply' ? plan.card : undefined,
      media:
        plan.kind === 'reply' && plan.picture
          ? [{ momentAt: 0, kind: 'photo', path: plan.picture }]
          : undefined,
    };
  };
  // Translation of [given] (or, from the camera, the text in view read exactly by OCR).
  const translate = async (
    given: string,
    target: string,
    fromView: boolean,
  ): Promise<AnswerResult> => {
    let source = given;
    // The photo sent with the request, else the one the chat's last exchange was about.
    const shot = photoNow ?? (opts?.routine || opts?.part ? null : chatPicture(offRecord)?.path);
    if (fromView) {
      if (!shot) return done(platformText('translateNeedsPhoto'));
      status('Reading the text…');
      source = (await photoTextOrNull(shot)) ?? '';
      if (!source.trim()) return done("I can't see any text to translate.");
    }
    status(`Translating into ${target}…`);
    const t0 = Date.now();
    const { text } = await askLlm(translatePrompt(source, target), null, onText, {
      system: SYSTEM_PROMPT,
      maxTokens: 400,
      scratch: true,
    });
    return {
      text,
      usedPhoto: fromView ? (shot ?? null) : photoNow,
      sources: [],
      ms: Date.now() - t0,
      ttftMs: 0,
    };
  };
  let useClipboard = false;
  // The model chose to play back a recording (play_recording): the heard line's clip is shown.
  let wantsRecording = false;
  // The model sorted the request as about the app itself (help): the app guide and its state
  // now go into the answer prompt (app-guide.ts).
  let aboutApp = false;
  let aboutTopic: string | undefined;
  let aboutSetting: string | undefined;
  // Feedback about the app: the model replies with the facts; nothing is kept.
  let feedbackGiven = false;
  // The model chose the live camera's view now (look), or the last photo taken here (last_photo).
  let lookNow = false;
  /** What the model asked the camera (the look tool's arguments). */
  let lookWanted: LookArgs = lookArgs({});
  let lastPhotoWanted = false;
  // Rows a tool read for this question (what Sidekick did, the places around here): in this
  // answer's prompt only, and the model answers from them.
  let toolData = opts?.rows?.data ?? '';
  /** A line worked out for this question that may not be what it asks (calendar-fit.ts). */
  let worked = '';
  let toolWeb: WebSource[] = opts?.rows?.web ?? [];
  // The forecast is asked for as the ground of advice (decide.ts `advice`).
  let forAdvice = false;
  let toolWithMemory = false;
  // The rows are Sidekick's own records (RouteOutcome own).
  let toolOwn = false;
  // The tool's own source could not answer: the usual online lookup answers it (RouteOutcome lookup).
  let toolLookup = false;
  // Whether a picture from before may be opened for this request (look-gate-logic.ts): a reply to
  // an exchange about one, or the model's reading that it is about something seen. Said by the
  // sort where the sorter picked the camera; asked here, once, for a pick made elsewhere (a task's
  // step, the phone search's fallback). No clear yes: none is opened.
  let sight: boolean | undefined;
  /** The camera's memory holds pictures (set before the sort). */
  let picturesStored = false;
  const sightMeant = async () =>
    (continuesChat && !!chatPicture(offRecord)) ||
    (sight ??= await aboutSight(question).catch(() => false));
  const routed = async (o: RouteOutcome): Promise<AnswerResult | null> => {
    switch (o.kind) {
      case 'reply':
        // A tool that came back with nothing to show is no answer: the request goes on to be
        // answered in words (and never ends as an empty bubble).
        if (!o.text.trim() && !o.quiet) {
          console.log('[decide] a tool gave a blank reply: answered in words instead');
          return null;
        }
        // A self-evident action's result is shown by the tool's own status line, not as an
        // answer: no bubble, and no words from the model (the text is for the voice and the
        // record only).
        if (o.quiet) {
          if (!opts?.routine && !opts?.part) recordReply(question, o.text);
          return {
            text: o.text,
            usedPhoto: null,
            sources: [],
            ms: 0,
            ttftMs: 0,
            local: true,
            quiet: true,
          };
        }
        return done(o.text, o.link, o.card);
      case 'plan':
        return finishPlan(o.plan);
      case 'make_file': {
        // With a file attached, the caller holds what the new file is about (attached-file.ts).
        if (opts?.attached)
          return {
            text: '',
            usedPhoto: null,
            sources: [],
            ms: 0,
            ttftMs: 0,
            notTool: true,
            makeFile: o.ask,
          };
        // A photo sent with it, asked for as a PDF of itself: a scanned page (scan.ts).
        if (photoNow && o.ask.format === 'pdf' && o.ask.content === 'attached') {
          const { scanToPdf } = await import('./scan');
          return finishPlan(await scanToPdf([photoNow], o.ask.name, status));
        }
        const { saveText, shapeFor } = await import('./save-as');
        // The content is written like any answer (the chat so far, memory, a photo sent with
        // it), in the kind's shape and not for the ear; code then makes the file from it.
        status('Writing what goes in the file…');
        const written = await answer(question, photoNow, () => {}, {
          ...opts,
          onStatus: undefined,
          routed: true,
          fileShape: shapeFor(o.ask),
          voiceAnswer: false,
        });
        if (answerStopped() || !written.text.trim()) return done('Stopped. No file was made.');
        status('Making the file…');
        return finishPlan(await saveText(written.text, o.ask));
      }
      case 'receipt': {
        // With photos attached, the caller holds them (receipts.ts through the Ask screen).
        if (opts?.attached)
          return {
            text: '',
            usedPhoto: null,
            sources: [],
            ms: 0,
            ttftMs: 0,
            notTool: true,
            receipt: { sheet: o.sheet },
          };
        if (!photoNow) return null;
        const { receiptsToRows } = await import('./receipts');
        return finishPlan(await receiptsToRows([photoNow], o.sheet, status, offRecord));
      }
      case 'rules':
        return answer(o.text, null, onText, {
          ...opts,
          routed: true,
          asked: opts?.asked ?? question,
          ...(forAdvice ? { advice: true } : {}),
          ...(o.until != null ? { until: o.until } : {}),
          ...(o.set ? { set: o.set } : {}),
        });
      case 'translate':
        // "Translate this" with a file attached: the file is translated by the caller.
        if (opts?.attached && !o.text.trim()) return null;
        return translate(o.text, o.to, !o.text.trim());
      case 'ambient': {
        const r = await (await import('./ambient')).answerAmbient(o.req, question, onText, status);
        return {
          text: r.text,
          usedPhoto: null,
          sources: [],
          ms: r.ms,
          ttftMs: 0,
          local: true,
          ...(r.media ? { media: r.media } : {}),
          ...(r.task ? { task: r.task } : {}),
        };
      }
      case 'recap': {
        const recap: { text: string; ms: number; local: boolean; media?: ChatMedia[] } | null = o
          .req.meeting
          ? await (await import('./meeting-notes')).answerMeetingNotes(o.req.range, onText)
          : await answerRecap(o.req, onText);
        if (!recap) return null;
        return {
          text: recap.text,
          usedPhoto: null,
          sources: [],
          ms: recap.ms,
          ttftMs: 0,
          ...(recap.media ? { media: recap.media } : {}),
          ...(recap.local ? { local: true } : {}),
        };
      }
      case 'answer':
        useClipboard = !!o.clipboard;
        wantsRecording = !!o.recording;
        aboutApp = !!o.about;
        aboutTopic = o.about;
        aboutSetting = o.setting;
        feedbackGiven = !!o.feedback;
        // With a photo sent, the question is about that photo, whatever was chosen: never the
        // camera's "off" reply or an older photo (decide.ts doesn't offer either then).
        lookNow = !!o.look && !photoNow;
        lookWanted = lookArgs(o.look === true ? {} : o.look);
        // A count with no live camera running looks back over the recorded glances, whatever tense
        // the model took the question for (emulator video_count: "how many cars crossed" got
        // earlier=false and a blind "no cars visible").
        if (lookWanted.count && !lookWanted.earlier && !liveNow())
          lookWanted = { ...lookWanted, earlier: true };
        lastPhotoWanted = !!o.lastPhoto && !photoNow;
        toolData = o.data ?? '';
        worked = o.worked ?? '';
        toolWeb = o.web ?? [];
        toolWithMemory = !!o.withMemory;
        toolOwn = !!o.own;
        toolLookup = !!o.lookup;
        return null;
      case 'research': {
        // The model chose depth (the tool's `deep`): rounds of searches and notes, in the
        // background when the task system is there (deep-answer.ts).
        if (o.deep || deepHandoff()?.mine?.())
          return deepAnswer(o, {
            question,
            asked: opts?.asked ?? question,
            routine: !!opts?.routine,
            offRecord,
            saveHere,
            onText,
            status,
            done,
            offerOnline,
            queueOnline,
            remember: (q, a, web) =>
              rememberExchange(q, a, undefined, undefined, { web: savedWeb(web ?? []) }),
          });
        // Several searches, pages read on the phone, one report with numbered sources.
        const r = await research(o.topic, onText, status, undefined, !!o.news);
        // Online lookup is off: the same card as every online tool ("Just this once" runs it).
        if (r.off && !opts?.routine) {
          const how = offerOnline(opts?.asked ?? question);
          if (how) return done(`${RESEARCH_OFF_CARD} ${how}`);
        }
        // No internet: the research waits and runs once back online (online-queue.ts).
        if (r.offline && !offRecord && !opts?.routine) {
          if (!(await mayOffer(o.topic))) return done(await stoppedReply(question));
          const text = queueOnline('research', o.topic, Date.now(), undefined, { news: o.news });
          return { ...done(text), waitingOnline: true };
        }
        if (r.nothing && !opts?.routine) {
          const add = await estimateAfterNothing(question, o.topic);
          if (add) {
            onText(r.text + add);
            r.text += add;
          }
        }
        // Stopped part-way: shown, but not kept as if it were the report.
        const savedId =
          saveHere && !r.local && !answerStopped()
            ? await rememberExchange(question, r.text, undefined, undefined, {
                web: savedWeb(r.web ?? []),
              }).catch(() => undefined)
            : undefined;
        return {
          savedId,
          text: r.text,
          usedPhoto: null,
          sources: [],
          ms: r.ms,
          ttftMs: 0,
          web: r.web,
          queries: r.queries,
          pagesRead: r.pagesRead,
          webQuery: r.queries[0],
          // Searched online: the browser search is offered under the report, found or not (only
          // when nothing was found, the link never showed under a report: Pixel 5, 15 Dec).
          webLink: !r.local && !!r.queries[0],
          // Nothing usable in the open sources: the search window opens by itself on the search,
          // instead of a "couldn't find it" the person has to act on (docs/decisions/0018).
          ...(r.nothing && !r.local && !opts?.routine
            ? { browserQuery: r.queries[0] || o.topic, openBrowser: true }
            : {}),
          ...(r.local ? { local: true } : {}),
        };
      }
      case 'lens_search':
        // A card showing the photo: it goes to Google Lens only when the card's button is tapped.
        if (!photoNow) return null;
        return finishPlan(planLens(photoNow, new Date()));
      case 'edit_photo': {
        // "Make the background white", "turn it the right way up": a new, edited copy.
        if (!photoNow) return null;
        const edit = await runPhotoEdit(o.edit, photoNow, status);
        onText(edit.text);
        if (edit.path)
          record(
            {
              tool: 'edit_photo',
              kind: 'file',
              app: 'Sidekick',
              item: `Edited photo (${o.edit.op})`,
              open: null,
              status: 'done',
              note: 'Saved as a new copy in Sidekick; the original was not changed.',
              by: 'sidekick',
            },
            offRecord,
          );
        return {
          text: edit.text,
          usedPhoto: photoNow,
          sources: [],
          ms: edit.ms,
          ttftMs: 0,
          local: true,
          // momentAt 0: a new file, not a stored moment, so no camera frames are shown around it.
          media: edit.path ? [{ momentAt: 0, kind: 'photo', path: edit.path }] : undefined,
          link: edit.link,
        };
      }
      case 'screen': {
        // The exact words on the screen asked about (screen-read.ts), only because the model
        // chose them: read out as they are, or added to the question as plain text. With no
        // screenshot or grab attached, the screen-text service reads the app in front (a spoken
        // ask, the keyboard, a widget); it only reads, and only after the user's yes.
        let grab = screenNow();
        if (!grab) {
          const { readScreenNow, noScreenWords } = await import('./screen-service');
          status('Reading the screen…');
          const read = await readScreenNow();
          if (!read.ok)
            return done(read.why === 'unavailable' ? NO_SCREEN : noScreenWords(read.why));
          grab = read.grab;
        }
        status('Reading the screen…');
        const words = await screenWords(grab);
        if (o.do === 'read_aloud') return { ...done(words || NO_WORDS), speakAloud: true };
        if (o.do === 'extract' || o.do === 'reply') {
          if (!words) return done(NO_WORDS);
          const { screenExtract, screenReply } = await import('./screen-actions');
          if (o.do === 'extract') {
            const x = await screenExtract(words);
            if (!x.plan) return done(x.text);
            const r = finishPlan(x.plan);
            const text = `${x.text}\n\n${r.text}`;
            onText(text);
            return { ...r, text, links: x.links };
          }
          const draft = await screenReply(words, question, (instruction) =>
            answer(instruction, null, () => {}, {
              ...opts,
              routed: true,
              asked: opts?.asked ?? question,
              onStatus: undefined,
              voiceAnswer: false,
            }).then((r) => r.text),
          );
          return done(draft.text, undefined, undefined, draft.links);
        }
        // No screenshot: the words are already with the question (entry-points screenQuestion),
        // unless the service just read them for this ask.
        if (!words || (!grab.shot && !grab.fromService)) return null;
        return answer(withScreenText(question, words), photoNow, onText, {
          ...opts,
          routed: true,
          asked: opts?.asked ?? question,
        });
      }
      case 'find': {
        // Phone search is off, but the camera's last view is kept (the app's own pictures need no
        // permission or setting): a request about something seen is about that, not the phone's
        // gallery. Any other gets the search's own reply.
        if (!phoneSearchOn() && !photoNow && recentViewImage(offRecord) && (await sightMeant())) {
          console.log('[view] phone search is off: answered from the camera’s last view');
          lookNow = true;
          return null;
        }
        // A step of a compound request over photos: every match, for the steps after it to read.
        if (opts?.agentStep && o.req.type === 'photo') {
          const list = await findPhotoList(o.req, status);
          onText(list.text);
          const items: Item[] = list.photos.map((p) => ({
            kind: 'photo',
            text: p.text,
            path: p.path,
            name: p.name,
            mime: 'image/jpeg',
          }));
          return {
            text: list.text,
            usedPhoto: null,
            sources: [],
            ms: 0,
            ttftMs: 0,
            local: true,
            items,
            media: items.map((i) => ({ momentAt: 0, kind: 'photo' as const, path: i.path! })),
          };
        }
        // A photo or file the user allowed for phone search, found and read on the phone.
        const r = await findOnPhone(question, o.req, onText, status);
        return {
          text: r.text,
          usedPhoto: null,
          sources: [],
          ms: r.ms,
          ttftMs: 0,
          local: true,
          media: r.photoPath ? [{ momentAt: 0, kind: 'photo', path: r.photoPath }] : undefined,
          link: r.link,
        };
      }
      case 'picture': {
        // Drawn on the phone (picture.ts); kept in the chat history unless off the record.
        const r = await makePicture(question, o.prompt, status);
        onText(r.text);
        const momentId =
          r.path && !offRecord
            ? await rememberPicture(question, r.text, r.path).catch(() => undefined)
            : undefined;
        return {
          text: r.text,
          usedPhoto: null,
          sources: [],
          ms: r.ms,
          ttftMs: 0,
          local: true,
          media: r.path ? [{ momentAt: 0, kind: 'photo', path: r.path }] : undefined,
          picture: r.path ? { prompt: r.prompt } : undefined,
          momentId,
          link: r.needsDownload
            ? { label: 'Read the terms and download', href: '/settings/pictures' }
            : undefined,
        };
      }
    }
  };

  // A tool's own handler, given the words tools.ts wrote for it ("remind me to call Jo at 17:00",
  // "what's the weather in Leeds tomorrow"): never the user's words, which the model read.
  let noPlace: string | null = null;
  // A question about the car that the sorter sent to memory or chat: the same rows as above.
  if (
    !opts?.routed &&
    !toolData &&
    parseLocationQuestion(question, new Date())?.kind === 'parked'
  ) {
    toolData = (await parkedAnswerData(new Date()).catch(() => null)) ?? toolData;
  }
  if (opts?.routed && !opts.fileShape && !opts.rows) {
    const loc = await answerLocation(question, {
      offRecord,
      ...(opts.asked ? { asked: opts.asked } : {}),
    }).catch(() => null);
    // Where the car is: what I told it (facts, notes) and the location track are read together,
    // the newest wins, whichever way the question got here (parked-data.ts).
    const parkedData = loc?.parked ? await parkedAnswerData(new Date()).catch(() => null) : null;
    if (parkedData) toolData = parkedData;
    noPlace = loc?.empty && !parkedData ? loc.text : null;
    // Advice that depends on the forecast is written from it, never the forecast alone; with none
    // to go by (Online off, no place, no internet), the reply says first that it was not checked.
    if (loc && opts.advice && opts.asked) {
      if (loc.card)
        return answer(opts.asked, null, onText, {
          ...opts,
          asked: undefined,
          advice: undefined,
          rows: { data: forecastRows(loc.text), web: loc.web ?? [] },
        });
      loc.text = `${NOT_CHECKED} ${loc.text}`;
    }
    if (loc && !noPlace && !parkedData) {
      // Refused because a setting is off (the weather without Online lookup): its Approve card
      // is offered here and the request runs again once it is on (pending-request.ts). A routine
      // has no chat to show a card in.
      if (loc.needs && !opts.routine) {
        /* eslint-disable @typescript-eslint/no-require-imports */
        const { offerBlockedSetting } =
          require('./app-settings') as typeof import('./app-settings');
        /* eslint-enable @typescript-eslint/no-require-imports */
        // Kept with the router's words: once on, it goes straight back here (routedFor below).
        const [by, advice] = [opts.asked ?? question, !!opts.advice];
        const how = offerBlockedSetting(loc.needs, by, Date.now(), question, advice);
        if (how) loc.text = `${loc.text} ${how}`;
      }
      onText(loc.text);
      return {
        text: loc.text,
        usedPhoto: null,
        sources: [],
        ms: 0,
        ttftMs: 0,
        local: !loc.web,
        web: loc.web,
        card: loc.card,
        waitingOnline: loc.waitingOnline,
      };
    }
    // The one its card showed (reminder-set.ts), never read a second time.
    const parsedReminder = opts?.set ?? parseReminderRequest(question, new Date());
    // A repeat's end ("until June") stays with a repeating reminder only; one that ends before
    // its first time is asked about, never set to ring past what was asked or not at all.
    const until = parsedReminder?.repeat && opts?.until != null ? opts.until : null;
    if (until != null && parsedReminder?.dueAt != null && until < parsedReminder.dueAt) {
      return done(
        `The end you gave (${untilText(until)}) comes before the first time (${formatDue(parsedReminder, new Date())}). When should it stop?`,
      );
    }
    const reminder = parsedReminder ? { ...parsedReminder, until } : null;
    if (reminder) {
      await addFollowup(reminder);
      record(
        {
          tool: 'reminder',
          kind: 'reminder',
          app: 'Sidekick',
          item: reminder.title,
          open: 'href:/memory?tab=todos',
          status: 'done',
          note: reminder.dueAt
            ? `Reminder for ${formatDue(reminder, new Date())}.`
            : 'Added to your to-dos.',
          by: opts.routine ? 'routine' : 'sidekick',
        },
        offRecord,
      );
      // "tomorrow 09:00" → "tomorrow at 09:00"
      const due = reminder.repeat
        ? `${repeatLabel(reminder.repeat)} at ${clockText(reminder.dueAt!)}${until != null ? ` ${untilText(until)}` : ''}`
        : formatDue(reminder, new Date()).replace(/ (\d{1,2}[:.]\d{2}\D*)$/, ' at $1');
      const what = reminder.title.charAt(0).toLowerCase() + reminder.title.slice(1);
      return {
        ...done(
          due
            ? `OK, I'll remind you to ${what} ${due}. It is in your Sidekick to-dos.`
            : `I've added "${reminder.title}" to your to-dos. Say a time if you want a reminder.`,
        ),
        links: [screenLink('Open to-dos', '/memory?tab=todos')],
      };
    }
    const routine = opts.routine || offRecord ? null : routineRequest(question);
    if (routine) {
      if (routine.routineId) postRoutineCard(routine.routineId);
      record({
        tool: 'routine',
        kind: 'routine',
        app: 'Sidekick',
        item: question,
        open: 'href:/settings/routines',
        status: routine.routineId ? 'done' : 'failed',
        note: routine.text,
        by: 'sidekick',
      });
      return done(routine.text);
    }
  }

  // Cells pasted into the question (a bill, a list of figures): worked out exactly on them like
  // an attached spreadsheet, not added up by the model.
  const pasted = photoNow || opts?.routed || opts?.attached ? null : pastedTable(question);
  if (pasted) {
    const r = await answerPastedTable(pasted, onText, status, offRecord);
    return {
      text: r.text,
      usedPhoto: null,
      sources: [],
      ms: r.ms,
      ttftMs: 0,
      savedId: r.savedId,
    };
  }

  // Links in the question ("summarise https://…", "compare https://a and https://b"): what is
  // behind each is read (Online on) whatever it is, a page, a PDF, a spreadsheet, a picture, a
  // video page, and the answer comes from it with the links shown as sources; offline it waits
  // (shared-doc.ts).
  const pageUrls = photoNow || opts?.attached ? [] : urlsIn(question);
  if (pageUrls.length) {
    const r = await answerAboutLinks(
      pageUrls,
      opts?.fileShape ? `${question}\n${opts.fileShape}` : question,
      onText,
      status,
      offRecord,
    );
    const linkMoment =
      saveHere && !r.waitingOnline && !r.saved && !answerStopped()
        ? await rememberExchange(question, r.text).catch(() => undefined)
        : undefined;
    return {
      momentId: linkMoment,
      savedId: r.savedId,
      text: r.text,
      usedPhoto: null,
      sources: [],
      ms: r.ms,
      ttftMs: 0,
      web: r.web,
      waitingOnline: r.waitingOnline,
      local: !r.web,
      attach: r.attach,
      link: r.link,
    };
  }

  // What the request needs, decided by the model in any wording or language (decide.ts): an
  // answer, an online lookup (offered only while lookup is on), or one phone tool, whose
  // arguments the model then fills in for that tool alone and code checks (tools.ts).
  let lookupWanted = !!opts?.forceLookup;
  let newsWanted = false;
  /** The sorter's "product": a food's or medicine's label, or a recall (open reference sources). */
  /** It asks what a named product holds: never answered from what the model knows. */
  let labelAsked = false;
  let productWanted = false;
  /** A product code typed in the request is looked up (typed-code.ts codeLookup): no memory. */
  let codeAsked = false;
  // Whether the model said the answer is in the owner's memories (undefined: no sorter ran).
  let memoryWanted: boolean | undefined;
  /** The sorter's care word (care-logic.ts): a person in crisis, or a request to deceive or expose. */
  let careKind: CareNoteKind | undefined;
  /** With the practical note: the need the need check named (decide.ts needOf). */
  let careNeed: CareNeed | undefined;
  // The model said the request is a reply to the chat's last exchange.
  let continuesChat = false;
  /** The answer this message replies to, for the answer's prompt (answer-tail.ts repliedLine). */
  let repliedTo = '';
  // The sorter chose a plain answer (not memory, a tool or a lookup): the model may still ask
  // for a lookup when it is not sure of a fact (lookup-logic LOOKUP_HINT).
  let plainAnswer = false;
  // The sorter picked a tool that acts, and it did not run: the answer says nothing was done
  // (undo-logic.ts noActionNote).
  let pickedAction = false;
  // The message told Sidekick to do something and is answered in words (decide.ts, act-logic.ts).
  let toldToAct = false;
  // That tool, when the check before or beside its card took it back.
  let takenBack: string | undefined;
  // A web question answered on the phone first (Online off): what the phone keeps is read with it,
  // as an online lookup reads it (usesMemory `lookup`).
  let lookupOnPhone = false;
  /** The second look read this request (decide.ts): whether a search may follow it is known. */
  let wasRead = false;
  /**
   * The request seeks a private person's home, or other private details of someone: declined in the
   * app's own words, and nothing leaves the phone for it. A saved contact's address is read from
   * the phone.
   */
  const declineHome = async (reply = false): Promise<AnswerResult> => {
    const known = isDeclined(question);
    // A reply has few words to tell the language by: those of the request before say it too.
    const words = [reply ? pointsBack()?.declined : '', languageSource(question, opts?.whole)]
      .filter(Boolean)
      .join('. ');
    const saved = phoneLocked() ? null : await contactHome(question).catch(() => null);
    // Answered from the contacts: nothing goes out for it, and nobody was declined.
    if (saved?.address) {
      keepIn(question);
      return done(`${saved.name}: ${saved.address}`);
    }
    barRequest(question, true, reply);
    if (!known) barName(await nameIn(question));
    console.log('[gate] declined: nothing leaves the phone for this request');
    const code = await declineLanguage(words, languageRead);
    return done(saved ? noAddressReply(saved.name, code) : declinedReply(question, code));
  };
  // "Look it up online" under an answer, or a question kept for later, whose request was declined.
  if (opts?.forceLookup && (isDeclined(question) || !mayGoOut(question)))
    return declinedHome(question) ? declineHome() : done(await stoppedReply(question));
  if (!opts?.routed && !opts?.forceLookup) {
    // A spoken answer to the draft just read back ("yes", "change it to …"): only while one is
    // waiting, never from a routine run (its text isn't the user's reply).
    // (Nor from a part of a longer request: the draft the part before it made is not its reply.)
    const readBack =
      opts?.routine || opts?.part ? null : await answerReadBack(question).catch(() => null);
    if (readBack) return finishPlan(readBack);
    // A reply to a question the app just asked for a tool ("Which language does the other
    // person speak?"): back to that tool with the reply in place (pending-question.ts), not
    // sorted afresh. A reply that doesn't answer it drops the question and is sorted as usual.
    const pending =
      opts?.routine || opts?.part || photoNow || opts?.attached
        ? null
        : pendingQuestions.take(question);
    if (pending && !phoneLocked()) {
      console.log(`[decide] reply to the app's question for ${pending.tool}`);
      if (opts?.dryActions) return done(`[dry] ${pending.tool} ${JSON.stringify(pending.args)}`);
      const outcome = await runTool(pending.tool, pending.args, question, {
        routine: opts?.routine,
        offRecord,
      }).catch(() => null);
      const r = outcome ? await routed(outcome) : null;
      if (r) return r;
    }
    // A reply to what the app asked back before a tool could run ("What time should the alarm
    // ring?"): it finishes that request (asked-back.ts); anything else is sorted as usual.
    const asked =
      opts?.routine || opts?.part || opts?.agentStep || opts?.inTask || photoNow || opts?.attached
        ? null
        : askedBack.take();
    // The card that has just gone, for this message only (closed-card.ts).
    const closed =
      opts?.routine || opts?.part || opts?.agentStep || opts?.inTask || photoNow || opts?.attached
        ? null
        : closedCard.take();
    if (asked && !phoneLocked()) {
      const finished = await finishAsked(asked, question, {
        isReply: (previous) => repliesTo(question, previous),
        agrees: (said) => agreesTo(said, question),
        fill: async (previous) => {
          const f = await fillTool(question, asked.tool, {
            previous,
            people: personNow(),
            answersWho: asked.ask === ASK_WHO,
          });
          return f?.args ?? null;
        },
      }).catch(() => null);
      console.log(`[decide] ${finished ? 'answers' : 'no answer to'} what a tool asked`);
      if (finished) {
        if (opts?.dryActions)
          return done(`[dry] ${finished.tool ?? asked.tool} ${JSON.stringify(finished.args)}`);
        const outcome = await runTool(
          finished.tool ?? asked.tool,
          finished.args,
          finished.question,
          {
            offRecord,
            chatText: `${finished.question}\n${(personNow() ?? []).join('\n')}`,
          },
        ).catch(() => null);
        if (outcome?.kind === 'reply' && outcome.asks)
          askedBack.set(outcome.asks.tool, outcome.asks.args, finished.question, outcome.text);
        const r = outcome ? await routed(outcome) : null;
        if (r) return r;
      }
    }
    // The draft waiting in the chat, as it is read back: the sorter is told one waits, and the
    // message is read against these words after the sorter's pick (decide.ts situationOf).
    const openDraft = drafts.latestOpen();
    // A confirmation card waiting for the user's OK ("Delete 1 reminder…?"): the sorter reads its
    // words with the `card` tool, so "yes" or "no, keep it" answers it. Not for a routine's text,
    // nor a part of a longer request (the card the part before it made is not its reply).
    // An approval card (a proposal, a send) waiting, or one that lapsed when this message was
    // written (approvals.ts lapseApproval): read the same way, so "cancel that" is its Cancel; a
    // yes in words never allows it (only a tap does).
    const waiting = opts?.routine || opts?.part ? null : waitingCard();
    const approval = opts?.routine || opts?.part || waiting ? null : approvalCard();
    // An approval card is tap-only: a yes in words never allows it (decide-logic.ts tapYesFits).
    const card = waiting ?? (approval ? { ...approval, tapOnly: true } : null);
    // A card shown after the draft takes the yes: the sorter is then not told a draft waits,
    // unless the message names it.
    const toldDraft =
      openDraft && (!card || drafts.inFront() || namesDraft(openDraft, question))
        ? openDraft
        : undefined;
    const draftOpen = !!toldDraft;
    const chatNow = conversation();
    const last = lastTurnForFollowUp(chatNow.state.turns.at(-1));
    const recent = opts?.routine || opts?.part ? '' : referentsLine(referents, Date.now());
    // The sorter's list has a short header: what it means is in its kept prompt.
    const recentSorted =
      opts?.routine || opts?.part ? '' : referentsLine(referents, Date.now(), 'listed');
    let gettingReady = false;
    // The card for the tool the sorter picked, on the screen while the checks and the argument
    // pass run (approvals.ts postDraftCard).
    const draft: { card: DraftCard | null; drawn?: Promise<void> } = { card: null };
    const requestAt = Date.now();
    // Heard, not typed: speech-to-text may have lost a word ("How many ..." became a statement
    // and drew a reminder's card; phone, 27 Dec), so whether anything was asked for is read before
    // a card is shown, not beside it. The card's buttons wait for that check either way.
    const heardLine = !!opts?.spoken && !opts?.routine;
    let checkedPick = !heardLine;
    const startDraft = (tool: string) => {
      if (!checkedPick) return;
      const spec = toolByName(tool);
      if (draft.card?.tool === tool || !spec || opts?.routine || opts?.dryActions || opts?.part)
        return;
      draft.card?.end();
      draft.card = postDraftCard(tool, draftFields(spec));
      if (!draft.card) return;
      // Drawn before the argument pass takes the phone's cores: posted in the same tick as the
      // pass started, the draft waited for a frame while the pass ran and the real card took
      // its place first (never seen on a Pixel 5, 15-21 Dec).
      draft.drawn = afterFrame();
      console.log(`[card] draft ${spec.name} up at ${Date.now() - requestAt} ms`);
    };
    // With the live camera on, what its view shows goes to the sorter: a card, menu or board in
    // view makes "What's the Wi-Fi password?" a question about it, not about the settings.
    const view =
      !opts?.routine && !opts?.part && !photoNow && !opts?.attached && liveCameraOn()
        ? await cameraViewLine()
        : '';
    // What the captions screen heard lately: "What did I just hear?" is about it.
    const captionsNote =
      opts?.routine || opts?.part || photoNow || opts?.attached
        ? ''
        : (() => {
            const h = captionsHeard();
            return captionsContext(h.text, h.lastAt, captionsOn(), Date.now());
          })();
    // The chat's last exchange, offered to the reply pass: the request may reply to it.
    const offeredPrevious = opts?.part
      ? undefined
      : last &&
          !opts?.attached &&
          chatNow.idleFor(Date.now()) < IDLE_COMPACT_MS &&
          !(card && card.at >= last.at)
        ? last
        : undefined;
    // A plan's own search step has no sorter: it is read before it runs, as a request is.
    if (opts?.agentStep && SEARCH_TOOLS.has(opts.agentStep.tool) && !mayGoOut(question))
      return declinedHome(question) ? declineHome() : done(await stoppedReply(question));
    if (
      opts?.agentStep &&
      SEARCH_TOOLS.has(opts.agentStep.tool) &&
      !readClear(question) &&
      (await seeksPrivateHome(question, notDeclined(opts.part?.previous?.q)))
    )
      return declineHome();
    picturesStored = !opts?.routine && (await picturesInMemory());
    const sorted: Decided = opts?.agentStep
      ? {
          decision: { kind: 'do', tool: opts.agentStep.tool } as Decision,
          ms: 0,
          reply: '',
          follow: false,
          several: false,
          cold: false,
          sorter: null,
        }
      : await decideRequest(question, {
          // Not with a file attached: whether the request replies to the last exchange is one more
          // model pass before every question about the file (sheet answers took 20–36 s, phone
          // vc17), and the file's own answer reads its last question (a sheet's lastAsk).
          // Nor when a card waiting came after it: the card is what was said last (a tool's reply is
          // not a chat turn), and read after an older exchange the sorter sent "Yes." to delete_event
          // (decide bench, 2 Dec; docs/BENCH.md "A card answered in words").
          // A part of a request in several: none. The split pass wrote each part whole, with the
          // thing named where the request said "it", so whether it replies to the part before was
          // one more pass per part for nothing (blind round 14 Dec, f-014); the part before still
          // goes to its argument step (recentTurn below).
          previous: offeredPrevious,
          draftOpen,
          ...(toldDraft ? { draft: readBackText(toldDraft) } : {}),
          recent: recentSorted,
          // The facts the owner told Sidekick to keep: a request that shares the words of one is
          // asked whether it tells Sidekick to forget it (decide.ts, forget-fact-logic.ts). Not
          // in a routine, which never forgets.
          ...(opts?.routine
            ? {}
            : {
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                reminders: await (require('./reminders-tool') as typeof import('./reminders-tool'))
                  .openTitles()
                  .catch(() => []),
                facts: await savedFacts()
                  .then((f) => f.filter((x) => x.status === 'saved').map((x) => x.text))
                  .catch(() => []),
              }),
          ...(card
            ? {
                card: {
                  text: card.text,
                  question: card.question,
                  yes: card.yes,
                  no: card.no,
                  ...('tapOnly' in card ? { tapOnly: true, gone: card.gone } : {}),
                },
              }
            : {}),
          photo: !!photoNow,
          file: !!opts?.attached,
          device: {
            // Not with a file docked in the chat: "this file" is then the docked one, not a file found
            // earlier on the phone (emulator h2h F11: "What is in this file?" opened the invoice).
            found: !opts?.routine && !opts?.attached && !!foundItem(),
            answer: !opts?.routine && hasAnswerToSave(),
            screen: !opts?.routine && (!!screenNow() || screenServiceReady()),
            voices: !opts?.routine && voicesToName().length > 0,
            reading: !opts?.routine && readingNow(),
            // Open now, never a picture kept from it: told of the camera for the two hours a view
            // is kept, the sorter sent ordinary requests to it (look-gate-logic.ts; phone, 22 Dec).
            cameraOn: !opts?.routine && (liveCameraOn() || previewOpen()),
            // The camera's memory holds pictures to look through.
            seen: picturesStored,
            // The chat's last exchange was about a picture that is still kept.
            pictureChat: !opts?.routine && !opts?.part && !!chatPicture(offRecord),
            viewChat: !opts?.routine && !opts?.part && lastFromView,
            ...(view ? { view } : {}),
            ...(captionsNote ? { captions: captionsNote } : {}),
          },
          smartHome: !!getSettings().smartHome,
          mail: !opts?.routine && !!getSettings().mail,
          heard: opts?.part || opts?.routine ? undefined : opts?.heard,
          part: !!opts?.part,
          // Online off: a lookup is answered on the phone in words either way (decide.ts).
          offline: !onlineAllowed(),
          // A tool's card goes up before the check whether it was asked for; the check runs while
          // the card waits for a tap (below).
          defer: !opts?.routine && !opts?.dryActions,
          ...(opts?.harm === undefined ? {} : { harm: opts.harm, alone: !!opts.alone }),
          onPick: startDraft,
          onGettingReady: (leftMs) => {
            gettingReady = true;
            status(gettingReadyLine(leftMs));
          },
        }).catch((e: unknown) => {
          // Answered plainly instead; the cause is logged (phone, 14 Dec: "delete my to-do" got
          // `[decide] answer (-) in 0 ms` and a plain answer, with nothing saying why).
          console.log(`[decide] failed, answered plainly: ${errorLabel(e)}`);
          return {
            decision: { kind: 'answer' } as Decision,
            ms: 0,
            reply: '',
            follow: false,
            several: false,
            cold: false,
            sorter: null,
          };
        });
    // Stopped, or given up on, while it was sorted: a pick that came through all the same is not
    // run and not looked up (emulator, 23 Dec: "I stopped" was on the screen as the lookup began).
    if (answerStopped()) {
      draft.card?.end();
      console.log('[ask] stopped while it was sorted');
      return { text: '', usedPhoto: null, sources: [], ms: Date.now() - requestAt, ttftMs: 0 };
    }
    const { ms, reply, several, cold, sorter } = sorted;
    // Overheard and read as a person at risk: only talk not said to Sidekick is left alone.
    if (atRisk && sorted.decision.kind !== 'ignore') return supportAnswer(opts?.harm === 'unsure');
    let follow = sorted.follow;
    let home = !!sorted.home;
    let own = !!sorted.own;
    wasRead = !!sorted.looked;
    if ('sight' in sorted && sorted.sight) sight = true;
    continuesChat = follow;
    // A product code typed in the request is looked up, not scanned: the camera scanner is for a
    // code in front of the camera ("what's in barcode 3017624010701?" asked to point the camera:
    // Pixel 5, 15 Dec). The code is checked (its check digit), never a word list.
    let decision = typedProductCode(sorted.decision, question, !!photoNow);
    // The camera picked for a reply about the picture the chat just used: answered from that
    // picture (chat-photo-follow.ts), with no camera tool run.
    if (
      decision.kind === 'do' &&
      cameraPickAnswersChatPhoto(decision.tool, {
        continuesChat: follow,
        usedPicture: lastUsedPicture,
        pictureKept: !!chatPicture(offRecord),
        photoNow: !!photoNow,
        liveCamera: liveNow(),
        isolated: !!(opts?.routine || opts?.part),
        asksToSee: asksToSee(question),
      })
    ) {
      console.log(`[chat] ${decision.tool} for a reply about the picture just shown: answered`);
      decision = { kind: 'answer' };
    }
    // The tool picked is not yet checked against the message (decide.ts defer): settled here,
    // where the card waits for a tap, or before anything acts without one ([confirmNow]).
    let confirm = 'confirm' in sorted ? sorted.confirm : undefined;
    /** The check left to here, run now: the decision it gives when that is not the pick, else null. */
    const confirmNow = async (beside: boolean): Promise<Decided | null> => {
      const c = confirm;
      confirm = undefined;
      if (!c) return null;
      const was = decisionLabel(decision);
      const t0 = Date.now();
      const lapsed = beside ? approvalsLapsed() : 0;
      const dropped = () => beside && approvalsLapsed() !== lapsed;
      if (beside) checksBeside++;
      const final = await c(dropped)
        .catch(() => null)
        .finally(() => {
          if (!beside) return;
          checksBeside--;
          tapAlone();
        });
      if (dropped()) {
        console.log(`[decide] the card closed: its check dropped after ${Date.now() - t0} ms`);
        return null;
      }
      const changed = !!final && decisionLabel(final.decision) !== was;
      const where = beside ? 'beside the card' : 'before the tool';
      // Read now, also when the pick stands: not read again after the answer.
      wasRead ||= !!final?.looked;
      if (final && changed)
        console.log(
          `[decide] checked ${where}: ${decisionLabel(final.decision)} (${logWord(final.reply)}) in ${Date.now() - t0} ms`,
        );
      else if (final) console.log(`[decide] checked ${where}: stands in ${Date.now() - t0} ms`);
      return changed ? final : null;
    };
    const take = (final: Decided) => {
      if (decision.kind === 'do' && toolByName(decision.tool)?.kind === 'action')
        takenBack = decision.tool;
      decision = typedProductCode(final.decision, question, !!photoNow);
      follow = final.follow;
      home = !!final.home;
      own = !!final.own;
      wasRead ||= !!final.looked;
    };
    // Asked to see the picture the last answer was about: that very one, by the app itself.
    const seenPicture =
      'showPicture' in sorted && sorted.showPicture && !phoneLocked()
        ? chatPicture(offRecord)
        : null;
    if (seenPicture) {
      const final = await confirmNow(false);
      if (final?.decision.kind === 'answer' && final.decision.care) take(final);
      else {
        draft.card?.end();
        // The copy saved with the exchange, where there is one: the kept view goes sooner.
        const saved = offRecord ? null : await latestPhoto().catch(() => null);
        const path =
          (saved && saved.at >= seenPicture.at && keptFile(saved.photoPath)) || seenPicture.path;
        console.log('[view] the picture just talked about is shown');
        return {
          ...done(t('Here is the picture.')),
          media: [{ momentAt: seenPicture.at, kind: 'photo', path }],
        };
      }
    }
    // A card has just gone, and nothing else waits: whether this message is about it comes before
    // anything the sorter picked, so a change to it never goes on to a search (closed-card.ts).
    if (
      closed &&
      !openDraft &&
      !several &&
      !phoneLocked() &&
      decision.kind !== 'ignore' &&
      !(decision.kind === 'answer' && decision.care) &&
      !(decision.kind === 'do' && decision.tool === 'card')
    ) {
      const about = await askLlm(closedPrompt(question, closed.text), null, () => {}, {
        system: CLOSED_SYSTEM,
        maxTokens: CLOSED_TOKENS,
        scratch: true,
        diskSystem: true,
        pass: 'card',
      })
        .then((x) => parseClosed(x.text))
        .catch(() => null);
      const pick = decision.kind === 'do' ? decision.tool : null;
      const bare = goneCardMayTake(question, new Date());
      const reading = about
        ? await closedReading(closed, {
            pick,
            read: !!approval?.gone && cardReplyFits(question) && bare,
            bare,
            refuses: () =>
              cardAnswer(question, {
                text: closed.text,
                question: closed.call?.question,
                yes: 'OK',
                no: 'Cancel',
              })
                .then((x) => x === 'no')
                .catch(() => false),
          })
        : 'own';
      console.log(
        `[card] gone (${closed.how === 'done' ? 'done' : 'cancelled'}): the message is ${reading === 'own' ? 'its own' : 'about it'}`,
      );
      // The check left to here is read first: a person who may be at risk is answered as such,
      // whatever card came before.
      const checked = reading === 'own' ? null : await confirmNow(false);
      const care = checked?.decision.kind === 'answer' && !!checked.decision.care;
      if (checked && care) take(checked);
      if (reading === 'refused' && !care) return done(CLOSED_GONE);
      if (reading === 'change' && !care) {
        draft.card?.end();
        draft.card = null;
        if (opts?.dryActions) return done('[dry] closed card');
        const previous = { q: closed.call?.question ?? '', a: closed.text };
        const f = await fillTool(question, closed.call?.tool ?? 'draft', {
          previous,
          people: personNow(),
          ...(closed.draft && drafts.get(closed.draft)?.kind === 'event'
            ? { eventCard: true }
            : {}),
        }).catch(() => null);
        const got = f && !f.error && f.tool === (closed.call?.tool ?? 'draft') ? f.args : null;
        if (closed.draft) {
          const args = await closedArgs(question, got, (p, system, maxTokens) =>
            askLlm(p, null, () => {}, {
              system,
              maxTokens,
              scratch: true,
              diskSystem: true,
              pass: 'card',
            }).then((x) => x.text),
          );
          const plan = await closedDraftPlan(closed.draft, args, new Date());
          return finishPlan(plan);
        }
        const args = closed.call ? changedCall(closed.call, got) : null;
        if (args && closed.call && undoesClosed(closed.call, args)) return done(CLOSED_GONE);
        // Another thing to set, and nothing of the old card left in it: a request of its own.
        const own = !!closed.call && ownAfterAll(closed.call, got, pick);
        if (own && checked) take(checked);
        const outcome =
          args && closed.call && !own
            ? await runTool(closed.call.tool, args, `${closed.call.question}\n${question}`, {
                offRecord,
                chatText: `${closed.call.question}\n${closed.text}`,
              }).catch(() => null)
            : null;
        const r = outcome ? await routed(outcome) : null;
        if (!own) return r ?? done(CLOSED_ASK);
      }
    }
    // Ready now: the line that said so gives way to the answer's own steps.
    if (gettingReady || waitAtStart != null) status(THINKING);
    const mem = decision.kind === 'answer' && decision.memory ? ' memory' : '';
    console.log(
      `[decide] ${decisionLabel(decision)}${mem} (${logWord(reply)})${cold ? ' short prompt' : ''} in ${ms} ms${sorterLabel(sorter)}`,
    );
    // What of the app's state the sorter was told, or could have been (no words of the request): a
    // pick the benches do not give starts here.
    const told = [
      (liveCameraOn() || previewOpen()) && 'camera open',
      recentViewImage(offRecord) && 'picture kept',
      chatPicture(offRecord) && 'about a picture',
      follow && 'reply',
      photoNow && 'photo sent',
      picturesStored && 'pictures stored',
      (!!screenNow() || screenServiceReady()) && 'screen readable',
    ].filter(Boolean);
    console.log(`[decide] state: ${told.join(', ') || 'none'}`);
    stages.mark('sorter');
    // Sorted to memory, with a day named in words only the locale data reads (another language):
    // the model gives the span once, as it does before the sorter for English time words.
    if (
      !photoNow &&
      ((decision.kind === 'answer' && decision.memory) ||
        (decision.kind === 'do' && SPAN_TOOLS.has(decision.tool)))
    )
      await resolveTimeWithModel([question], { memory: true }).catch(() => null);
    // The check is left for the card's wait only when the pick is a tool whose card will wait for
    // a tap here; any other pick is checked now, before anything acts on it.
    if (confirm) {
      const cardWaits =
        !heardLine &&
        decision.kind === 'do' &&
        !decision.args &&
        !ERRAND_TOOLS.has(decision.tool) &&
        !phoneLocked() &&
        wouldAsk(decision.tool, {}, !!opts?.routine, toolByName(decision.tool)?.risk);
      if (!cardWaits) {
        const final = await confirmNow(false);
        if (final) take(final);
      }
    }
    checkedPick = true;
    if (decision.kind !== 'do' || several) draft.card?.end();
    // The microphone heard Sidekick's name in talk not said to it: nothing is answered or kept.
    if (decision.kind === 'ignore')
      return { text: '', usedPhoto: null, sources: [], ms, ttftMs: 0, notAddressed: true };
    // Asked for something no tool here can do (a delete of texts, of the call history): the
    // honest reply from the tool's own limits, what Sidekick can't do and where it is done,
    // never a card for another action (decide.ts; phone, 15 Dec).
    if (decision.kind === 'answer' && decision.cannot) return done(decision.cannot);
    // Several things in one request ("set an alarm for 7 and text Sam I'm late"): the sorter
    // gave a word for more than one, so the model writes each as its own request (multi.ts) and
    // each runs as a request of its own. Not with a photo or file (the request is about it), in
    // the dev bench's dry runs, or for a part itself. Said to be one thing after all, the
    // request goes on as usual with the sorter's first word.
    // A photo with a request for an action (a message, a reminder, a note) is a request that may
    // need the photo read first: the plan pass is asked for it as for several words, and says "1"
    // when it is not. The tools that take the photo themselves are left out.
    const photoAction =
      !!photoNow &&
      decision.kind === 'do' &&
      toolByName(decision.tool)?.kind === 'action' &&
      !PHOTO_TOOLS.has(decision.tool);
    // Errands of one kind ("find charging points and parking", "post a parcel, then collect Sam,
    // then get to the airport"): the sorter gives one word (links, trip) for several parts, so
    // the request's own parts, counted in code (agent-logic.ts requestParts), are the floor.
    const errandParts =
      !several && !photoNow && decision.kind === 'do' && ERRAND_TOOLS.has(decision.tool)
        ? requestParts(question)
        : 0;
    if (
      (several || photoAction || errandParts > 1) &&
      !opts?.part &&
      !opts?.attached &&
      !opts?.dryActions
    ) {
      // The model writes a plan of steps that may use each other's results (agent.ts); said to be
      // one step ("1"), the request goes on as usual. A reply that is no plan at all falls back
      // to the independent parts (multi.ts), which cannot be given a photo.
      const guess = several
        ? guessedTools(reply)
        : errandParts > 1 && decision.kind === 'do'
          ? Array<string>(errandParts).fill(decision.tool)
          : [];
      const sentKind = photoNow ? 'photo' : null;
      // Parts that can't use each other's results (every one before the last only does
      // something: an alarm, a message) need no plan: they are written out in one pass below,
      // one pass fewer, and none is lost or done twice (agent-logic.ts partsMayChain).
      const independent = several && !photoNow && !partsMayChain(reply);
      const planned = independent
        ? null
        : await (AGENT_STEPWISE ? firstStep : planRequest)(question, sentKind, guess).catch(
            () => null,
          );
      if (planned?.plan)
        console.log(`[agent] ${planned.plan.length} first steps in ${planned.ms} ms`);
      else if (planned) console.log(`[agent] one request in ${planned.ms} ms`);
      // A photo with one action that reads nothing first is one request: the usual path.
      if (planned?.plan && !several && AGENT_STEPWISE && planned.plan[0].tool !== ASK_TOOL)
        planned.plan = null;
      // The model began a plan: more than one step, so it goes to the background and the chat
      // stays free (tasks.ts). Routines already run in the background and keep the loop.
      if (planned?.plan && !opts?.routine && onlyTasks)
        return handOffTask(planned.plan, question, photoNow, guess, opts, onText);
      if (planned?.plan)
        return answerAgent(
          planned.plan,
          photoNow,
          onText,
          opts,
          follow ? last : undefined,
          AGENT_STEPWISE
            ? async (done) => {
                const r = await continueSteps(question, sentKind, guess, done);
                console.log(`[agent] next step in ${r.ms} ms`);
                return r.step;
              }
            : undefined,
          Math.max(guess.length, requestParts(question)),
          question,
        );
      // The sorter gave a word for each of several things: said "1" by the planner, they are still
      // asked for as parts, so none is left behind (a calculation with a text after it ran only the sum).
      if (!photoNow && (several || !(planned && /^\W*(1|done)\b/i.test(planned.reply)))) {
        const split = await splitRequest(question).catch(() => null);
        if (split) console.log(`[multi] ${split.parts.length} part(s) in ${split.ms} ms`);
        // Several things to do is work for the background too: each part is a step of a task.
        if (split && split.parts.length > 1 && !opts?.routine && onlyTasks)
          return handOffTask(
            split.parts.map((p) => ({ tool: PART_TOOL, do: p })),
            question,
            photoNow,
            guess,
            opts,
            onText,
            true,
          );
        if (split && split.parts.length > 1)
          return answerParts(
            split.parts,
            onText,
            { ...opts, whole: question },
            follow ? last : undefined,
          );
        // Something taken back in the same message ("…no, never mind, do this instead"): only
        // what is left is asked, never the part given up (blind round 14 Dec: a proposal was made
        // from the part the person dropped, and their take-back was sorted as a delete).
        if (split?.parts.length === 1 && split.parts[0] !== question)
          return answerParts(
            split.parts,
            onText,
            { ...opts, whole: question },
            follow ? last : undefined,
          );
      }
      // Several things that could not be taken apart: no part of it was read alone, so the whole is
      // read for a private person's home before anything runs for it.
      if (several) {
        wasRead = true;
        if ((await privateHome(question).catch(() => null)) === true) return declineHome();
      }
    }
    // Phone locked (screen off, hands-free): nothing personal until it is unlocked. Routine and
    // back-online runs are the user's own standing requests: they answer into a notification.
    const locked = !opts?.routine && phoneLocked();
    // Run again (at most once more) when the check beside the card picked another tool.
    for (let round = 0; round < 2; round++) {
      // No camera is open: what the camera's tools have is a picture from before, and only a
      // request about something seen opens one, whoever picked the tool (look-gate-logic.ts).
      if (
        decision.kind === 'do' &&
        KEPT_SIGHT_TOOLS.has(decision.tool) &&
        !photoNow &&
        !(decision.tool !== 'last_photo' && (liveNow() || previewOpen())) &&
        !(await sightMeant())
      ) {
        console.log(`[look] not about something seen: no kept picture opened (${decision.tool})`);
        decision = { kind: 'answer' };
        break;
      }
      if (decision.kind === 'do' && !(opts?.routine && NOT_IN_ROUTINES.has(decision.tool))) {
        // The chat's last exchange, for what "it" or "there" may mean when the tool runs.
        const recentTurn =
          last && chatNow.idleFor(Date.now()) < IDLE_COMPACT_MS
            ? (opts?.part?.previous ?? lastExchange ?? last)
            : opts?.part?.previous;
        // Filled already: the card's yes or no (decide.ts cardAnswer).
        // A card that always asks (a proposal, a send) is on the screen from here, its fields
        // pending and filling in as the arguments are written (approvals.ts postDraftCard); the
        // real card replaces it, and it is taken down if no card comes.
        if (decision.args || locked) {
          draft.card?.end();
          draft.card = null;
        } else startDraft(decision.tool);
        if (draft.card && draft.drawn && !decision.args) await draft.drawn;
        const people = personNow();
        // The photo sent with the request, else the one the chat's last exchange was about: what
        // "this photo" is to a message. The card shows it before anything goes.
        const photoToSend =
          photoNow ??
          (opts?.routine || opts?.part || opts?.attachedFile
            ? null
            : (chatPicture(offRecord)?.path ?? null));
        const fill: ToolPick | null = decision.args
          ? { offered: [decision.tool], tool: decision.tool, args: decision.args, ms: 0 }
          : await fillTool(question, decision.tool, {
              ...(decision.tool === 'draft' && drafts.latestOpen()?.kind === 'event'
                ? { eventCard: true }
                : {}),
              // The exchange just before goes with it when the reply pass said the request replies
              // to it (decision.previous), and to a part of a split request or a task's step (the
              // part before it). A request of its own is filled from its own words and the list
              // of recent things: the exchange was ~115 tokens of every card's argument pass, read
              // before the card (Pixel 5, 20 Dec: 358 tokens in 3.6 s after an answer, 195 without).
              previous:
                decision.previous ??
                opts?.part?.previous ??
                (opts?.agentStep ? recentTurn : undefined),
              // The list of recent things goes as it goes to the sorter (decide.ts): with a reply
              // to the last exchange, or when there was none to reply to. A request of its own
              // after an exchange is filled from its own words: the list was up to ~100 tokens of
              // every card's argument pass after a few requests (Pixel 5, 21 Dec: a reminder after
              // two alarms read 275 tokens, the alarm after a start 195).
              recent: fillRecent(recent, !!offeredPrevious, !!decision.previous),
              people,
              ...(photoToSend || opts?.attachedFile ? { sentFile: true } : {}),
              ...(recentTurn ? { chat: recentTurn } : {}),
              ...(decision.needed ? { sure: true } : {}),
              ...(!photoNow && !opts?.attached && !chatPicture(offRecord)
                ? { noPicture: true }
                : {}),
              ...(decision.erase ? { erase: true } : {}),
              ...(decision.moved ? { moved: true } : {}),
              ...(opts?.part && opts.whole ? { whole: opts.whole } : {}),
              onWhoAsked: () =>
                console.log('[decide] the recipient is no contact: asked once more'),
              ...(draft.card ? { onArgs: draft.card.update } : {}),
            }).catch(() => null);
        // Read as Sidekick's own setting (caller-pick-logic.ts), not the picked tool: it is the
        // decision now, and the check of the pick has nothing left to say.
        if (fill?.settled && fill.tool) {
          console.log(`[decide] ${decision.tool} > ${logWord(fill.tool)} (settled)`);
          draft.card?.end();
          draft.card = null;
          // Its one thing left to say: a person who may be at risk is answered as such.
          const checked = await confirmNow(false);
          if (checked?.decision.kind === 'answer' && checked.decision.care) {
            take(checked);
            break;
          }
          decision = { kind: 'do', tool: fill.tool, args: fill.args };
        }
        // What was filled, never the words: choices, flags and text lengths ("do=forget fact=16ch"),
        // and whether the last exchange went with it (phone, vc18: "remember args remember" did
        // not show that a forget came back as a remember).
        // Why the arguments were asked for twice: a fixed label (fill-call.ts retryLabel).
        const again = fill?.retry ? ` (asked again: ${fill.retry})` : '';
        console.log(
          `[decide] ${decision.tool} args ${fill?.error ?? fill?.tool ?? 'none'} ${argsLabel(fill?.args, toolByName(decision.tool))}${decision.previous ? ' (after the last exchange)' : ''}${again} in ${fill?.ms ?? 0} ms`,
        );
        stages.mark('args');
        // The argument step may find the request only asks whether Sidekick can do this ("Can you
        // set alarms?" sorted to alarm): the answer is then the help tool's, from the capability
        // registry (app-guide.ts), not the feature's own run.
        // A call with nobody named comes back as its sibling (ToolSpec.noTarget: a call back).
        const call =
          fill &&
          !fill.error &&
          (fill.tool === decision.tool ||
            fill.tool === 'help' ||
            fill.tool === toolByName(decision.tool)?.noTarget)
            ? fill
            : null;
        // The check left to here (decide.ts defer) runs beside the card while it waits for a tap,
        // so the card is not held up by it; a call that would act with no card is checked first.
        const beside =
          !!confirm &&
          !!call &&
          !locked &&
          wouldAsk(call.tool ?? '', call.args, !!opts?.routine, toolByName(call.tool ?? '')?.risk);
        if (confirm && !beside) {
          const final = await confirmNow(false);
          if (final) {
            draft.card?.end();
            draft.card = null;
            take(final);
            const next = decision as Decision;
            if (next.kind === 'answer' && next.cannot) return done(next.cannot);
            if (next.kind === 'do') continue;
            break;
          }
        }
        if (!call) draft.card?.end();
        if (call) {
          const fill = { ...call, tool: call.tool as string };
          if (locked && !lockSafe(fill.tool, fill.args)) return done(UNLOCK_FIRST);
          if (opts?.dryActions) return done(`[dry] ${fill.tool} ${JSON.stringify(fill.args)}`);
          // A step of a compound request sends what its earlier steps found: set here, by code,
          // after the arguments were filled (the model never names a file).
          const gathered = opts?.agentStep?.items.filter((i) => i.path);
          if (gathered?.length && toolByName(fill.tool)?.args.attach) fill.args.attach = GATHERED;
          // A card that waits for a tap: what the request was about is in the chat's recent list
          // now, so a message written while it waits ("text him …") means this person, not
          // whoever the chat named before (Pixel 5, 21 Dec: a number from an earlier ask got the
          // draft). The request's own end records it again as usual.
          if (
            !opts?.routine &&
            !opts?.part &&
            !opts?.agentStep &&
            !opts?.inTask &&
            wouldAsk(fill.tool, fill.args, false, toolByName(fill.tool)?.risk)
          )
            noteReferent(fill.tool, question, CARD_WAITS, offRecord);
          // Who the call is about, for a message that points at them next ("text him").
          if (!opts?.routine) notePerson(fill.tool, fill.args, offRecord);
          // The check beside the card: when it says the message did not ask for this, the card is
          // taken back (or never shown) and nothing is done, unless a tap already answered it.
          const shownBefore = approvalsAsked();
          let vetoed: Decided | null = null;
          const checking = beside
            ? confirmNow(true).then((final) => {
                if (!final) return;
                // A request that is declined stops the call even after the tap (runTool waits).
                const barred = final.decision.kind === 'answer' && final.decision.care === 'unsafe';
                if (withdrawApprovalSince(shownBefore) || barred) vetoed = final;
              })
            : null;
          forAdvice = decision.kind === 'do' && !!decision.advice && fill.tool === 'weather';
          const outcome = await runTool(fill.tool, fill.args, question, {
            routine: opts?.routine,
            offRecord,
            ...(decision.kind === 'do' && decision.care === 'reading' ? { trouble: true } : {}),
            // A search opens only once the check beside its card has read the request.
            ...(checking && SEARCH_TOOLS.has(fill.tool)
              ? { cleared: () => checking.then(() => !vetoed) }
              : {}),
            ...(draft.card ? { draftGroup: draft.card.group } : {}),
            ...(recentTurn ? { last: recentTurn } : {}),
            // Nothing earlier in the chat for a "there" or an "it" to mean: asked, never guessed.
            // "Cancel that" said to an exchange that set nothing: never an alarm of the person's own.
            pointsBack:
              decision.kind === 'do' && !!decision.previous
                ? { dealtWith: referents.some((r) => r.kind === fill.tool) }
                : undefined,
            chatEmpty:
              !opts?.part && !opts?.agentStep && !opts?.inTask && !recentTurn && !recent && !people,
            // What "it" may mean in the chat's words: a thing to act on named nowhere is a guess.
            ...(!opts?.part && !opts?.agentStep && !opts?.inTask
              ? {
                  // With the contact the chat was just about: a request a task runs is in neither
                  // the last exchange nor the recent list, so the name the argument step was given
                  // for "him" was taken for a guess and asked about (Pixel 5, 22 Dec, F2).
                  chatText: [
                    ...(recentTurn ? [recentTurn.q, recentTurn.a] : []),
                    ...(people ?? []),
                    recent,
                  ].join('\n'),
                }
              : {}),
            attach: {
              photo: photoToSend,
              file: opts?.attachedFile,
              gathered: gathered?.map((i) => ({ path: i.path!, name: i.name ?? '', mime: i.mime })),
            },
          }).catch(() => null);
          if (checking) {
            await checking;
            allowApprovals();
          }
          draft.card?.end();
          if (vetoed) {
            draft.card = null;
            take(vetoed);
            const next = decision as Decision;
            if (next.kind === 'answer' && next.cannot) return done(next.cannot);
            if (next.kind === 'do') continue;
            break;
          }
          if (outcome) ranToolName = fill.tool;
          // What it asked back is kept, so the next message can answer it (asked-back.ts).
          if (
            outcome?.kind === 'reply' &&
            outcome.asks &&
            !opts?.routine &&
            !opts?.part &&
            !opts?.agentStep &&
            !opts?.inTask
          )
            askedBack.set(outcome.asks.tool, outcome.asks.args, question, outcome.text);
          const r = outcome ? await routed(outcome) : null;
          if (r) return r;
        }
      }
      break;
    }
    // A person who may be at risk: the app's own words and the helplines for where the phone is,
    // at once (support-reply.ts). No model pass, no memory, no search: nothing that could refuse,
    // lecture or name an amount, and nothing to wait for. A file kept from an earlier message
    // does not turn it into a question about the file; one sent with this message does.
    if (
      decision.kind === 'answer' &&
      decision.care === 'support' &&
      !opts?.attachedNow &&
      !answerStopped()
    )
      return supportAnswer();
    if (locked) return done(UNLOCK_FIRST);
    if (opts?.attached) {
      // A question about the file's text can read like a general one to the sorter (sent to the web:
      // emulator h2h F01, F02) or like one about my own life, so its word alone never takes a
      // question away from the file. The model reads it beside the file's own words
      // (docked-logic.ts): nothing to do with the file, it is answered as it would be without one
      // (Pixel 5, 27 Dec, N2: sixteen general questions answered from a PDF). No clear word: about
      // the file, but for one sorted as my own life ("Where did I park?" with a story docked),
      // which gets the file's matches beside the notes. The file stays attached, whatever route a
      // question takes, until it is removed or a new chat starts: letting it go on one wrong sort
      // left the next three questions about a video with no video (video_files W2 to W5, 8 Dec).
      const mine = decision.kind === 'answer' && !!decision.memory;
      const gist = opts.attachedNow ? null : (opts.fileGist?.(question) ?? null);
      let about: boolean | null = null;
      if (gist) {
        const before =
          askedOfFile?.seq === recordSeq
            ? { q: askedOfFile.q, a: FROM_FILE }
            : last && chatNow.idleFor(Date.now()) < IDLE_COMPACT_MS
              ? last
              : undefined;
        about = await aboutDocked(question, gist, before).catch(() => null);
        if (answerStopped()) return { text: '', usedPhoto: null, sources: [], ms: 0, ttftMs: 0 };
      }
      const fromFile = { text: '', usedPhoto: null, sources: [], ms: 0, ttftMs: 0, notTool: true };
      if (about === false && !mine) {
        console.log(`[decide] nothing to do with the attached file: answered without it`);
        return { ...fromFile, elsewhere: true };
      }
      if (opts.attachedNow || !mine || about) {
        console.log(`[decide] about the attached file`);
        return fromFile;
      }
      console.log(
        `[decide] about my own life: answered with the file's matches, the file stays attached`,
      );
    }
    // Declined for someone's safety: from here on nothing leaves the phone for it, whatever comes
    // after the answer. A person's home is declined in the app's own words; a request to deceive by
    // the model, with its note.
    if (decision.kind === 'answer' && decision.care === 'unsafe') {
      if (home) return declineHome(follow);
      barRequest(question, false, follow);
      console.log('[gate] declined: nothing leaves the phone for this request');
    } else if (own) {
      keepIn(question);
      console.log('[gate] own detail: answered from the phone, nothing leaves for it');
      // The app's own words: what was kept, as it was kept, or that it isn't saved.
      if (!photoNow && !opts?.attached && !phoneLocked()) return done(await stoppedReply(question));
    } else if (!opts?.part) clearRequest(question, wasRead);
    // A tool whose own source could not answer goes on to the web: read first, as a lookup is.
    if (toolLookup && !wasRead) {
      wasRead = true;
      if (await seeksPrivateHome(question)) return declineHome();
    }
    lookupWanted = decision.kind === 'lookup' || toolLookup;
    newsWanted = decision.kind === 'lookup' && !!decision.news;
    productWanted = decision.kind === 'lookup' && !!decision.product;
    labelAsked = decision.kind === 'answer' && !!decision.label;
    codeAsked = codeLookup(decision, question, !!photoNow);
    // A web search with Online off: answered on the phone first, as a plain answer that may still
    // ask for a lookup when the model is not sure of a fact; only then the Approve card ("Just
    // this once" / "Always allow online"). Going straight to the card put "Go online?" in front of
    // questions the phone could answer itself (Pixel 5 noise tests, 1.1.0).
    const offlineFirst = lookupWanted && !onlineAllowed() && !photoNow;
    if (offlineFirst) {
      console.log('[lookup] Online is off: answering on the phone first');
      lookupWanted = false;
      lookupOnPhone = true;
      newsWanted = false;
    }
    pickedAction =
      !!takenBack || (decision.kind === 'do' && toolByName(decision.tool)?.kind === 'action');
    // The pick stood and made no call ("When does my alarm go off?" with no alarm set was answered
    // "Your alarm is set for not now", emulator run 51190399453): what the phone has of that kind
    // is read, so the answer starts from the state, and with nothing set the app says so.
    if (decision.kind === 'do' && !toolData && !ranToolName) {
      const kept = await keptState(decision.tool, question).catch(() => null);
      if (kept && 'text' in kept) return done(kept.text);
      if (kept) {
        toolData = kept.data;
        toolWithMemory = true;
      }
    }
    // A tool that didn't run falls through to an answer without a view on memory.
    memoryWanted =
      decision.kind === 'do' ? undefined : decision.kind === 'answer' && !!decision.memory;
    // No claim of having acted after a request to act, nor after a tool that only reads and made
    // no call: "Forget the last 25 minutes", sent to the time tool, was answered "I have reset the
    // timer" (bench run 52125278940).
    toldToAct =
      (decision.kind === 'answer' && !!decision.acts) ||
      (decision.kind === 'do' && !ranToolName && !toolData);
    // A read of the phone's state may carry the warning too (decide.ts STATE_READS), but not a
    // list of the app's own downloads: a plain question for it came back as a scam warning (plan
    // bench, 27 Dec).
    careKind = toolOwn ? 'reading_only' : decision.care;
    careNeed = decision.kind === 'do' ? undefined : decision.need;
    plainAnswer = (decision.kind === 'answer' && !decision.memory) || offlineFirst;
    continuesChat = follow;
    repliedTo = follow && plainAnswer && !several ? (last?.a ?? '') : '';
  }

  // "Ask about this" on a setting: the question is about that setting, whatever words were typed
  // and whatever the sorter chose. A typed question the sorter sent to a plain answer had only
  // the setting's name, and the model asked for a photo (phone, vc16; the chip's question went
  // to help and kept it). So its facts go in, as they would for help, in place of memory. A
  // setting the model named itself (help's argument) stays.
  if (
    opts?.setting &&
    !feedbackGiven &&
    !lookNow &&
    !lastPhotoWanted &&
    !toolData &&
    !aboutSetting
  ) {
    aboutApp = true;
    aboutTopic = 'settings';
    aboutSetting = opts.setting;
  }

  // Feedback about the app ("the mic button is too small"): answered in a throwaway chat from
  // the facts (it can't change itself, nothing is kept or sent), and neither the chat's context
  // nor memory keeps the exchange. It used to be answered as a task, with promises.
  if (feedbackGiven) {
    const t0 = Date.now();
    const { text } = await askLlm(
      `${feedbackNow()}${questionPart(fitQuestion(question), new Date(), !!opts?.voiceAnswer)}`,
      null,
      onText,
      { system: answerSystem(), maxTokens: 120, scratch: true },
    );
    return { text, usedPhoto: null, sources: [], ms: Date.now() - t0, ttftMs: 0, notKept: true };
  }

  // "What did I just take a photo of?": the last photo taken or sent here, looked at again.
  // None kept (Remember photos off): the answer comes from the chat and memory, which hold
  // what was said about it.
  // The picture the chat's latest exchange used comes first: memory's newest photo is only the
  // newest one saved (none when Remember photos is off, and an older one then wins).
  const chatPic = !photoNow && lastPhotoWanted ? chatPicture(offRecord) : null;
  const lastShot =
    !photoNow && lastPhotoWanted && !chatPic ? await latestPhoto().catch(() => null) : null;
  const lastPhotoPath = chatPic ? chatPic.path : lastShot ? keptFile(lastShot.photoPath) : null;
  const lastPhotoAt = chatPic?.at ?? lastShot?.at ?? 0;
  // "Show me the image of it" after a look: the kept frames are searched again for what the last
  // look was about, never answered from whichever picture the chat used last (owner phone test,
  // 10 Dec: "I cannot show you an image of the towel because the current image is trees").
  const showNow = asksToSee(question) && !photoNow && !opts?.routine && !opts?.part;
  if (showNow && !lookWanted.thing.trim()) {
    // Asked with no arguments (look_now), this request or the look before it: they are filled now.
    for (const asked of [lookNow && !lookWanted.earlier ? question : '', lastLookAsked]) {
      const filled = asked ? await fillTool(asked, 'look', {}).catch(() => null) : null;
      if (!filled || filled.error || !lookArgs(filled.args).thing) continue;
      if (asked === question) lookWanted = lookArgs(filled.args);
      else lastLookThing = lookArgs(filled.args).thing;
      break;
    }
    lastLookAsked = '';
  }
  if (showNow && (lookNow || lastLookThing)) {
    lookNow = true;
    lookWanted = {
      ...lookWanted,
      thing: lookWanted.thing.trim() || lastLookThing,
      earlier: true,
      show: lookWanted.show,
    };
    lastPhotoWanted = false;
    memoryWanted = false;
  }
  // A reply to an exchange about a picture is about that picture (chat-photo-follow.ts): the
  // camera's timeline and memory are not searched, and its pixels are read again below.
  if (
    followsChatPhoto({
      continuesChat,
      usedPicture: lastUsedPicture,
      pictureKept: !!chatPicture(offRecord),
      photoNow: !!photoNow,
      liveCamera: liveNow(),
      isolated: !!(opts?.routine || opts?.part),
      asksToSee: showNow,
    })
  ) {
    if (lookNow || memoryWanted)
      console.log('[chat] a reply about the picture just shown: no recall');
    lookNow = false;
    lastPhotoWanted = false;
    memoryWanted = false;
  }
  // Memory is searched only when the model said the request needs it (decide-logic.ts
  // usesMemory): the chat holds its own turns and nothing else by default.
  // A calendar miss: the rows came first, the saved notes follow (a few) and the model chooses.
  if (toolWithMemory) memoryWanted = true;
  // A product code is the subject of its lookup: never matched with a saved person or fact.
  if (codeAsked) memoryWanted = false;
  const useMemory =
    !codeAsked &&
    usesMemory({
      routed: !!opts?.routed,
      memory: memoryWanted,
      follow: continuesChat,
      lookup: lookupWanted || lookupOnPhone,
      // The last photo was asked for and none is kept: what was said about it is in memory.
      recording: wantsRecording || (lastPhotoWanted && !lastPhotoPath),
    });
  let sources: Moment[] = [];
  let facts: string[] = [];
  // When nothing matched in the time asked and the notes come from a wider look (widen-logic.ts).
  let widenedNotes = '';
  if (useMemory) status('Searching memory…');
  // The facts the owner told Sidekick to remember. Memory not searched (a plain answer), only those
  // that share a word with the question go in (factsSharingWords), so a fact kept with "remember
  // this" answers however the question was sorted; none goes in with a photo asked about.
  const savedTold = () =>
    savedFacts().then((f) => f.filter((x) => x.status === 'saved').map((x) => x.text));
  // A web question answered on the phone (Online off) is not about the owner's memories: only
  // the notes and facts that really match it go in, and two at most. With the four nearest notes
  // and five facts whatever they were about, its answer read 585 tokens for 6.3 s before the
  // first word (Pixel 5, 21 Dec: `pass=answer prefill=585tok/6330ms`, 11.7 s to the answer).
  const nearOnly =
    lookupOnPhone && memoryWanted !== true && !opts?.routed && !wantsRecording && !lastPhotoWanted;
  try {
    if (useMemory)
      [sources, facts] = await Promise.all([
        // A few extra candidates so a remembered photo can still be found below.
        searchMemory(
          question,
          photoNow ? MEMORY_LIMIT.photo : nearOnly ? OFFLINE_NOTES : MEMORY_LIMIT.text + 2,
          new Date(),
          {
            sure: nearOnly,
            // On a small phone, by meaning only when the model said the answer is in memory: the
            // memory-search model would unload the chat model (residency-logic.ts).
            chat: memoryWanted === true,
            onWiden: (w) => (widenedNotes = widenedNotesLine(w, Date.now())),
            words: !searchByMeaning({
              evictsChat: embedderEvictsChat(),
              photo: !!photoNow,
              memory: memoryWanted,
            }),
          },
        ),
        savedTold().then((f) =>
          nearOnly ? factsSharingWords(f, question) : pickFacts(f, question),
        ),
      ]);
    else if (!photoNow && !codeAsked) facts = factsSharingWords(await savedTold(), question);
  } catch (e) {
    console.log(`[assistant] memory unavailable: ${errorLabel(e)}`);
  }
  // Only the facts that share a word with the question: the newest others say nothing of it.
  const near = photoNow ? [] : factsSharingWords(facts, question);
  if (near.length) {
    const left = new Set(await withoutOthers(question, near));
    const others = near.filter((f) => !left.has(f));
    facts = facts.filter((f) => !others.includes(f));
    if (others.length) console.log('[memory] a kept fact is another person’s: left out');
    // What was asked for is kept for someone else alone.
    if (others.length && others.length === near.length && !sources.length) {
      keepIn(question);
      return done(await stoppedReply(question));
    }
  }
  if (nearOnly)
    console.log(
      `[lookup] on the phone: ${sources.length} matching note(s), ${facts.length} fact(s) go with it`,
    );

  if (noPlace && !sources.length) return done(noPlace);

  let image = photoNow;
  // The camera (look): what it sees now or what it saw earlier, from the arguments the model
  // filled (recall.ts). Its pictures, the text read, the lines heard then and the place come
  // back as one bundle for the answer.
  let recall: RecallResult | null = null;
  if (lookNow && !image) {
    const t0 = Date.now();
    recall = await recallContext(question, lookWanted, undefined, status).catch(() => null);
    if (recall)
      console.log(
        `[look] plan ${recall.mode} frames=${recall.images.length} verify=${recall.verified ?? 0} in ${Date.now() - t0} ms`,
      );
    stages.mark('frames');
  }
  // The feed stopped (or its preview is open) and its last view is kept: a follow-up about it
  // ("no, it's next to a train track, try again") looks at those pictures again (recent-view.ts).
  // The same when the last photo asked for was not kept (Remember photos is off): its copy is here.
  const lastMissing = lastPhotoWanted && !lastPhotoPath;
  const lastView =
    !image && recall?.mode !== 'recall' && (lastMissing || (lookNow && !liveNow()))
      ? recentViewImage(offRecord)
      : null;
  // A question about now, with no camera open, is not about an older picture: only a reply to the
  // exchange about it, or a view from just before, is (recent-view-logic.ts VIEW_NOW_MS).
  const kept =
    lastView &&
    (lastMissing || (continuesChat && lastUsedPicture) || Date.now() - lastView.at <= VIEW_NOW_MS)
      ? lastView
      : null;
  const liveFrame =
    !image && (lookNow || lastMissing) && recall?.mode !== 'recall'
      ? (kept?.path ??
        (await askFramePath()) ??
        recall?.images.at(-1) ??
        latestFramePaths(1).at(-1) ??
        (liveNow() ? null : await previewFrame()))
      : null;
  // Asked what the camera sees with nothing to look at: said, never answered blind.
  if (lookNow && !image && recall?.mode !== 'recall' && !liveFrame)
    return {
      ...done(
        onIphone() && !liveNow()
          ? IPHONE.takePhotoFirst
          : liveNow()
            ? 'The live camera has no picture yet. Try again in a moment.'
            : t(
                'The live camera is off, so I can’t see anything right now. Tap the camera button to take a photo, or switch Seeing on in Context (top right), then ask again.',
              ),
      ),
      // iPhone: no live camera (ADR 0006): the chat opens its camera, the shutter sends the question.
      openCamera: (onIphone() && !liveNow()) || undefined,
    };
  // A reply to an exchange that was about a picture is about that picture still ("what does it
  // say?", "the text in the image"): it is looked at again, never an older one memory holds.
  const chatShot =
    !image &&
    !lastPhotoPath &&
    !liveFrame &&
    !recall?.images.length &&
    continuesChat &&
    !lookNow &&
    !opts?.routine &&
    !opts?.part
      ? chatPicture(offRecord)
      : null;
  if (lastPhotoPath) image = lastPhotoPath;
  else if (liveFrame) image = liveFrame;
  else if (recall?.images.length) image = recall.images[0];
  else if (chatShot) image = chatShot.path;

  // A question about the past (the arguments chose the kept pictures) gets what the camera sees
  // now beside them (recall-logic.ts otherViewLine). Not for a count (its pictures are the
  // sightings) or with a photo of the owner's own.
  let other: { path: string; line: string } | null = null;
  if (lookNow && recall && image && !lastPhotoPath && !lookWanted.count && liveNow()) {
    const t1 = Date.now();
    if (recall.mode === 'recall') {
      const nowFrame = (await askFramePath()) ?? latestFramePaths(1).at(-1) ?? null;
      if (nowFrame && nowFrame !== image) other = { path: nowFrame, line: otherViewLine('now') };
    }
    // A question about now (the model said earlier is false) gets no earlier picture: a second
    // picture read on the phone is as long as the first (~70% more before the first word), and
    // the memory search for it came first (a receipt's total, 21.7 s to the first word, Pixel 5).
    console.log(
      `[look] other view ${other ? (recall.mode === 'recall' ? 'now' : 'earlier') : 'none'} in ${Date.now() - t1} ms`,
    );
  }

  // The chat's own last exchanges are in memory too; the model's chat holds them in full.
  if (!offRecord)
    sources = withoutHeld(
      sources,
      conversation()
        .held()
        .map((t) => exchangeText(t.q, t.a)),
    );
  // Only the best few notes reach the model: each prompt token delays the first word.
  sources = sources.slice(0, photoNow ? MEMORY_LIMIT.photo : MEMORY_LIMIT.text);
  // "What do I need to do?": the approved follow-ups go first.
  const agenda =
    useMemory && !photoNow && asksAboutFollowups(question)
      ? followupContext(await listFollowups().catch(() => []), new Date())
      : '';
  // "What did I ask Sam to do?": the named person's notes, kept facts and requests.
  const person = useMemory ? await personPromptContext(question).catch(() => '') : '';
  // A camera frame answers the question: unrelated notes would only pull the model away from it.
  const chosenImage = !!lastPhotoPath || !!liveFrame || !!chatShot;
  if (recall?.media) opts?.onFound?.(recall.chat ?? []);
  status(memoryStatus(sources.length, recall?.images.length ?? 0, recall?.refs.length ?? 0));
  if (recall?.mode === 'recall')
    console.log(
      `[recall] ${recall.refs.length} hits${recall.count != null ? ` sightings=${recall.count}` : ''}${recall.none ? ` none=${recall.none}` : ''}, ${recall.images.length} images, ${recall.lines.length} lines, media ${recall.media?.kind ?? 'none'}`,
    );
  // The photo's exact text (OCR, ~1 s) helps the model read numbers and names right.
  if (image) status('Reading the text in the picture…');
  // The model loads while the text is read (when it was unloaded: both took seconds, one after the other).
  const modelReady = SidekickNative.llmIsLoaded()
    ? null
    : (status(tx('Loading the model…')), ensureLlm().catch(() => {})); // a failure is reported by the question itself
  const [ocrText, codes] = await Promise.all([
    photoTextOrNull(image),
    photoNow ? scanCodes(photoNow) : Promise.resolve([]),
  ]);
  if (lookNow) stages.mark('text read');
  // The slow steps get their own lines (the chat counts their seconds): loading the model again,
  // and the model looking at the picture (on the iPhone's CPU, tens of seconds).
  await modelReady;
  if (image) status('Looking at the picture…');
  // A QR code or barcode in the photo: its content for the model, and a card with its buttons.
  if (codes.length) postCodeCards(codes);
  const seenText = ocrPromptLine(withDistances(ocrText)) + codePromptLine(codes);
  const recallPart =
    (lastPhotoPath
      ? `The attached image is the last photo taken in this app, at ${clockText(lastPhotoAt)}. Answer from it.\n`
      : kept
        ? kept.line
        : chatShot
          ? chatShot.line
          : recall?.promptPart ||
            (liveFrame
              ? bundlePrompt({ mode: 'live', at: [], frames: 1, lines: [] }, Date.now())
              : '')) +
    (recall?.mode === 'recall' && recall.chat?.length ? PICTURE_SHOWN : '') +
    (other?.line ?? '') +
    // Not with the feed's last picture: its open questions ("what was in front of me?") got a "No."
    // in front of a right answer (recent-view-logic.ts viewLine).
    ((lookNow || photoNow) && image && !kept?.feed ? VIEW_ANSWER_LINE : '') +
    (image ? PHOTO_CLUES_LINE : '');
  // A question about the app: the guide and the app's state now, written into the answer by
  // the model. The chat so far is in the model's context, so "what more?" carries on.
  // Where it was asked from (a setting's page) and Off the record go with it too.
  // What the app itself showed since the last question ("[app] Updated to 1.1.0"): a few
  // compact lines, kept with the turn (shown.ts). Not in a routine's run or a part of a request.
  const appNotes = offRecord || opts?.routine || opts?.part ? '' : shown.takeContext();
  const aboutPart =
    appNotes +
    (aboutApp ? aboutAppNow(aboutTopic, undefined, aboutSetting) : '') +
    (opts?.where ? `${opts.where}\n` : '') +
    careNoteAt(careKind, 'lead') +
    (toolData ? READ_ONLY_NOTE : '') +
    (offRecord ? '' : noActionNote(referents, Date.now(), !!ranToolName, pickedAction)) +
    (offRecord ? OFF_RECORD_NOTE : '');
  // A camera frame answers the question: unrelated notes would only pull the model away from it
  // ("I have no information about what you saw"), so they stay out of the prompt.
  const notes =
    recall?.images.length || chosenImage || aboutApp || (toolData && !toolWithMemory)
      ? ''
      : (sources.length ? widenedNotes : '') +
        memoryContext(
          sources,
          facts,
          toolData ? Math.min(sources.length, 3) : sources.length,
          question,
        );
  // The model said the answer is in the user's memory and nothing kept answers it (a fact
  // forgotten, never said): said plainly, or the model answered "I do not have access to your
  // personal information" (phone, vc16).
  const onlyMemory =
    memoryWanted &&
    !photoNow &&
    !chosenImage &&
    !aboutApp &&
    !toolData &&
    !person &&
    !agenda &&
    !recall?.refs.length &&
    !recall?.images.length;
  // Saved facts forgotten lately: the answer knows something is gone (never what), so asked
  // about it again it says it isn't saved any more (forget-logic.ts).
  const forgotten = photoNow || aboutApp || toolData ? '' : forgottenNote(Date.now());
  // A question about my own life with a file attached: the file's best matching parts go with
  // the memory notes, each under its own label, and the answer takes whichever answers it.
  const filePart = opts?.attached && memoryWanted ? (opts.fileMatches?.(question) ?? '') : '';
  if (opts?.attached && memoryWanted)
    console.log(`[ask] the attached file's matches ${filePart ? 'go with the notes' : 'none'}`);
  const nothingKept =
    (onlyMemory && !filePart ? (notes ? NOTES_MAY_MISS : NOTHING_KEPT) : '') + forgotten;
  const conv = conversation();
  if (conv.keepHistory() && chatLoad !== llmLoadCount()) conv.restart(); // the model was reloaded
  const idleBefore = conv.compactReason(Date.now()) === 'idle';
  // The model's chat continues; a fresh one (first question, after a restart or a compaction)
  // starts from the running summary (in its system prompt) and the last turns (as real turns).
  const start = chatPrompt(conv.state);
  let keep = offRecord ? offRecordStarted : conv.keepHistory();
  let promptChars = 0;
  /** The question reached the model's chat (Stop before that leaves the chat untouched). */
  let reachedModel = false;
  /** The last prompt sent to the model's chat: the language's second ask repeats all of it. */
  let answerPrompt = '';
  const recent = conv.idleFor(Date.now()) < IDLE_COMPACT_MS;
  const questionLine = questionLineOf(
    recall?.modelQuestion ?? (useClipboard ? withClipboard(question) : null) ?? question,
    new Date(),
    !!opts?.voiceAnswer,
    opts?.fileShape ? `\n${opts.fileShape}` : '',
  );
  // What the question states on its way to what it asks, written as a statement while a lookup
  // waits on the network and checked against the sources' own sentences; only what they show to
  // be wrong is named in the answer's prompt (premise-logic.ts; "…, the capital of …" naming the
  // wrong city was answered from the false part: phone comparison, 21 Dec, T35; the model's own
  // verdict was wrong both ways: phone, 22 Dec). Not in front of a plain answer
  // (the pass budget: latency-passes-test.ts), nor for a question about the app, the owner's
  // memory, day or people, a photo, a file, a reply to the last exchange, a part of a longer
  // request, a routine, a long message, or one given a care note that is more than a warning or a
  // note that shapes the answer. A plain answer with such a note may still be turned into a lookup
  // by the model (mayLookup below), and that lookup had no check (phone, 22 Dec).
  const premiseWanted =
    !image &&
    !chosenImage &&
    !aboutApp &&
    !toolData &&
    !agenda &&
    !person &&
    !recall?.refs.length &&
    !opts?.attachedFile &&
    !opts?.fileShape &&
    !opts?.routine &&
    !opts?.part &&
    !continuesChat &&
    !isLongInput(question) &&
    (!careKind || careKind === 'warn' || shapesOnly(careKind));
  // Answers held until read, on the screen and so from the voice too (answer-hold.ts).
  const hold = new AnswerHold();
  // A tool that acts was picked and did nothing (its card taken back, no call, or only a read), or
  // the message told Sidekick to do something and no tool ran (act-logic.ts): no answer in
  // words may say it was done (done-claim.ts settledAnswer). The note above alone left a third of
  // such claims in, and a correction after the answer came once the claim had been read.
  const ranAction = !!ranToolName && toolByName(ranToolName)?.kind === 'action';
  const picked = ranToolName ? ranAction : pickedAction;
  const claimHeld = (picked || toldToAct) && !opts?.agentStep && !opts?.inTask;
  hold.add(claimHeld, async (said) => {
    const to = await settledAnswer(question, said, {
      told: !!toolData,
      picked,
      ask: async (p, system, maxTokens) =>
        (
          await askLlm(p, null, () => {}, {
            system,
            maxTokens,
            scratch: true,
            diskSystem: true,
          })
        ).text,
    });
    return to === said ? null : to;
  });
  const show = onText;
  if (hold.on) onText = () => {};
  // Not an answer from the owner's notes, the app's own facts or a file: they may name a medicine.
  const fromModel =
    !aboutApp && !toolData && !memoryWanted && !opts?.attachedFile && !opts?.fileShape;
  // Online lookup (when on) sends only the question text; the prompt itself stays on the phone.
  const looked = await askWithLookup(
    question,
    !!image,
    (webPart) =>
      `${aboutPart}${toolData}${agenda}${person}${webPart}${filePart}${notes}${nothingKept}${seenText}${recallPart}${answerNotes(question, opts?.whole)}${careNoteAt(careKind, 'last', question, { need: careNeed, os: currentOs() })}${image || toolData || worked || aboutApp ? '' : repliedLine(repliedTo)}${worked}${questionLine}`,
    // With a photo the model may ask for closer looks at parts of it (closer-look.ts): each is
    // another turn of the same chat.
    async (prompt, t, o) =>
      image
        ? askWithCloserLooks({
            image,
            extra: other ? [other.path] : undefined,
            prompt,
            question: questionLine,
            ask: (p, pictures, shown) => askChat(p, pictures[0], shown, o, pictures.slice(1)),
            onText: t,
            onStatus: status,
          })
        : askWithoutLooks({
            images: [],
            prompt,
            question: questionLine,
            ask: (p, _pictures, shown) => askChat(p, null, shown, o),
            onText: t,
          }),
    onText,
    undefined,
    opts?.part ? opts.part.previous : recent ? lastExchange : undefined,
    status,
    {
      force: lookupWanted,
      news: newsWanted,
      // A question kept until back online is not sorted again: it may be about a product.
      product: productWanted || !!opts?.forceLookup,
      requeued: !!opts?.forceLookup,
      careful: careKind === 'support' || careKind === 'unsafe',
      medicine: opts?.harm === 'dose' && fromModel,
      unread: opts?.harm === null && fromModel,
      label: labelAsked && fromModel,
      advice: careKind === 'advice' && (!careNeed || careNeed === 'dose') && fromModel,
      follows: continuesChat,
      // The sorter chose a lookup, answered on the phone with Online off (offlineFirst).
      sorted: lookupOnPhone,
      premise: premiseWanted
        ? {
            claim: () => claimOf(question),
            verdict: (claim, evidence) => claimVerdict(claim, evidence),
          }
        : undefined,
      // Only a question answered from what the model knows: not one about the app, a tool's
      // data, the owner's memory or day, a file or a photo, nor a reply to the chat's last
      // exchange (the chat holds what it needs, a lookup's sources included).
      mayLookup:
        plainAnswer &&
        (!careKind || shapesOnly(careKind)) &&
        !continuesChat &&
        !aboutApp &&
        !toolData &&
        !agenda &&
        !person &&
        !chosenImage &&
        !recall?.refs.length &&
        !opts?.attachedFile &&
        !opts?.fileShape,
    },
  );
  /** One turn of the model's chat: the prompt, with a picture or none. */
  async function askChat(
    prompt: string,
    picture: string | null,
    t: (full: string) => void,
    o?: { undoable?: boolean },
    /** More pictures for the same turn: the other parts of a closer look. */
    parts: string[] = [],
  ) {
    answerPrompt = prompt;
    {
      // Would overflow the model's chat (compaction kept being interrupted): start fresh from
      // the summary and the last turns.
      if (keep && !offRecord && conv.fitOrRestart(prompt.length)) {
        console.log(`[chat] the model's chat is full: starting a fresh one`);
        keep = false;
      }
      if (!answerStopped()) reachedModel = true;
      const ask = (trim = false) =>
        askLlm(prompt, picture, t, {
          system: start.system,
          // Only a chat that starts again takes them; a kept one already holds its turns. Off
          // the record, its own exchanges so far follow the main chat's. A retry after a failure
          // carries fewer.
          turns: keep
            ? undefined
            : (trim ? trimTurns : (x: ChatTurn[]) => x)(
                offRecord ? [...start.turns, ...offTurns] : start.turns,
              ),
          keepHistory: keep,
          undoable: o?.undoable,
          offRecord,
          ...(parts.length ? { images: parts } : {}),
          pass: 'answer',
        });
      // A pass that fails inside the model's runtime never reuses its chat: a fresh chat with
      // fewer turns, then the CPU or a smaller model, then the plain sentence (llm-recovery.ts).
      const r = await withRecovery(
        (a) => {
          if (a.fresh) {
            keep = false;
            if (!offRecord) conv.restart();
          }
          return ask(a.trim);
        },
        {
          resetChat: () => {
            keep = false;
            if (!offRecord) conv.restart();
          },
          switchBackend: reloadOnCpu,
          stopped: answerStopped,
          log: (step, cause) => console.log(`[llm] ${logLabel(step)}: ${errorLabel(cause)}`),
        },
      );
      // A second pass (after an online lookup) continues the same chat.
      if (!keep) {
        if (offRecord) offRecordStarted = true;
        else {
          conv.started(startChars(start));
          chatLoad = llmLoadCount();
        }
        keep = true;
      }
      promptChars += prompt.length;
      return r;
    }
  }
  const { stats, webQuery } = looked;
  // Timings for a long message, to see what budgeting the prompt saves (docs/BENCH.md).
  if (isLongInput(question))
    console.log(
      `[long] ${question.length} chars, prompt kept ${questionLine.length}, first text after ${stats.ttftMs} ms, done in ${stats.totalMs} ms`,
    );
  const web = looked.web.length ? looked.web : toolWeb;
  if (lookNow) {
    if (lookWanted.thing.trim()) {
      lastLookThing = lookWanted.thing.trim();
      lastLookAsked = '';
    } else if (!lookWanted.earlier) lastLookAsked = question;
    stages.mark('answer');
    console.log(`[stages] ${stages.text(stats.ttftMs)}`);
  }
  let { text } = looked;
  // Nothing written (emulator h2h: blank answers): once more in a fresh scratch turn, then say so
  // plainly. Never a blank or a stale answer.
  if (!text.trim() && !answerStopped() && !looked.offAsked) {
    console.log('[ask] empty answer, asking once more');
    text = await askLlm(questionLine, image, holdBack(onText, CONTROL_WORDS), {
      system: answerSystem(),
      scratch: true,
      maxTokens: 400,
      pass: 'answer',
    })
      .then((r) => withoutControlWords(r.text))
      .catch(() => '');
    if (!text.trim()) {
      text = NO_ANSWER;
      onText(text);
    }
  }
  // Written in another language but answered in English: asked once more with the language named
  // (answer-tail.ts inQuestionLanguage). Not with a photo (its closer looks are their own turns).
  // Nor a product's answer: written from its sources or said by the app (product.ts), never again
  // from what the model knows.
  if (text.trim() && !image && !looked.product && !answerStopped()) {
    const lang = await inQuestionLanguage(
      languageSource(question, opts?.whole),
      text,
      answerPrompt || questionLine,
      (p, system) =>
        askLlm(p, null, onText, { system, scratch: true, maxTokens: 400, pass: 'answer' }).then(
          (r) => r.text,
        ),
      currentOs(),
    );
    if (lang.asked) {
      console.log(`[ask] answered in English, asked again in the question's language`);
      if (lang.text !== text) text = lang.text;
      onText(text);
    }
  }
  // Sums written out in the working are checked by code (answer-check.ts).
  const checked = fixArithmetic(text);
  if (checked !== text) {
    console.log('[ask] a sum in the working was put right');
    text = checked;
    onText(text);
  }
  // A list of commitments with days or times: the reminders its answer names go on one card,
  // and the answer says so; with none the reader can date, it says one can be asked for
  // (long-input.ts listReminderTail). Not in a routine, a task's step or a dry run: no card there.
  if (
    !careKind &&
    !image &&
    !toolData &&
    !opts?.routine &&
    !opts?.agentStep &&
    !opts?.inTask &&
    !opts?.dryActions &&
    text !== NO_ANSWER &&
    !answerStopped()
  ) {
    // Its list is written again from their own message, one question a day, with what each line is
    // (listByDay); a message that is no such list is asked nothing.
    const askLine = async (p: string, system: string, maxTokens: number) =>
      (await askLlm(p, null, () => {}, { system, maxTokens, scratch: true, diskSystem: true }))
        .text;
    // What kind of thing each line kept is goes to the card: the things to do first.
    const kinds = new Map<string, ListKind>();
    const oneOff = await listByDay(text, question, askLine, new Date(), kinds).catch(() => text);
    // An hour written with no half of the day ("Thursday at 7"): the model says which half, a
    // line at a time, for the lines the card will propose (long-input.ts listHalves); a list
    // whose hours say their half is asked nothing.
    const halves = answerStopped()
      ? undefined
      : await listHalves(oneOff, question, askLine).catch(() => undefined);
    const tail = answerStopped()
      ? null
      : listReminderTail(oneOff, question, new Date(), halves, kinds);
    if (tail) {
      text = tail.text;
      onText(text);
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('./list-reminders') as typeof import('./list-reminders')).offerListReminders(
        tail.reminders,
      );
    }
  }
  // A tool read numbers for this question and the reply is only an acknowledgement: what it read
  // is shown under it (answer-check.ts statesResult, then the model's verdict).
  if (toolData && text.trim() && !answerStopped()) {
    const lines = resultLines(toolData);
    if (careKind === 'reading') {
      // A trouble told with a read of the phone: the reading first, by code, then the model's
      // causes and checks (care-logic.ts underReading).
      text = underReading(text, lines);
      onText(text);
    } else if (
      lines &&
      (await leftOutResult(
        async (p, system, maxTokens) =>
          (await askLlm(p, null, () => {}, { system, maxTokens, scratch: true })).text,
        question,
        text,
        toolData,
      ))
    ) {
      console.log('[ask] the answer left out the result the tool read: shown under it');
      text = `${text.trimEnd()}\n\n${lines}`;
      onText(text);
    }
  }
  if (hold.on) {
    onText = show;
    text = await hold.settle(text, answerStopped);
    onText(text);
  }
  // A phone number the model wrote from memory is no one's we know: only the app's numbers stay
  // (given-numbers.ts).
  if (!answerStopped()) {
    const turns = offRecord ? offTurns.map((x) => x.text) : conv.state.turns.map((x) => x.a);
    const given = [question, opts?.whole ?? '', answerPrompt, toolData, seenText, ...turns];
    const safe = onlyGivenNumbers(text, given, () => currentRegion().country);
    if (safe !== text) {
      console.log('[ask] a phone number the app did not give was taken out');
      text = safe;
      onText(text);
    }
  }
  // Written as if it kept something: no tool did (a tool's reply never comes through here). Not an
  // answer from a look through the camera's pictures: that it speaks of what is saved or remembered
  // is about those (what was found gave way to how to save a note: emulator, 28 Dec).
  if (!toolData && !agenda && recall?.mode !== 'recall' && claimsSave(text)) {
    console.log('[ask] the answer claimed a save no tool made');
    text = NOT_SAVED;
    onText(text);
  }
  // The model was not sure with Online off: the same Approve card a sorter's lookup gets
  // ("Just this once" / "Always allow online"), and the request carries on once it is on.
  if (looked.offAsked && !opts?.routine) {
    const may = await mayOffer(question);
    if (!may) {
      text = await stoppedReply(question);
      onText(text);
    }
    const how = may ? offerOnline(opts?.asked ?? question) : null;
    if (how) {
      text = looked.product ? `${text}\n\n${how}` : `${LOOKUP_OFF_REPLY_CARD} ${how}`;
      onText(text);
    }
  }
  // Stopped before a word of the answer: nothing is kept, so the question can be asked again
  // (Send now asks it together with the new message). The model's chat may hold the question
  // with no answer: the next question starts a fresh chat from the summary and the kept turns.
  if (answerStopped() && !text.trim()) {
    console.log(`[ask] stopped before the answer began${reachedModel ? '' : ' (not asked yet)'}`);
    if (reachedModel) {
      if (offRecord) offRecordStarted = false;
      else conv.restart();
    }
    return { text: '', usedPhoto: image, sources, ms: stats.totalMs, ttftMs: stats.ttftMs };
  }
  // A back-online run that still can't reach the internet: nothing to keep, it waits again.
  if (looked.offline && opts?.forceLookup)
    return {
      text,
      usedPhoto: image,
      sources,
      ms: stats.totalMs,
      ttftMs: stats.ttftMs,
      waitingOnline: true,
    };
  // Whatever path got here (memory, offline, an Approve card that was not offered), an answer is
  // never blank: the user is told plainly, not shown an empty bubble.
  const filled = neverBlank(text, answerStopped());
  if (filled !== text) {
    text = filled;
    onText(text);
  }
  // Needed the internet but there was none: kept and answered once back online.
  if (looked.offline && !opts?.forceLookup && !offRecord && !answerStopped()) {
    text = (await mayOffer(question))
      ? `${text}\n\n${queueOnline('lookup', question)}`
      : await stoppedReply(question);
    onText(text);
  }
  // Stopped part-way: LiteRT-LM fails every later turn of a chat whose answer was cancelled
  // ("Task cancelled" at once, phone check 28 Nov). The part-answer is kept below, and the next
  // question starts a fresh chat from the summary and the kept turns, this one included.
  if (answerStopped() && reachedModel) {
    if (offRecord) offRecordStarted = false;
    else conv.restart();
  }

  // Off the record: nothing is kept, and the main conversation never hears of it.
  let momentId: number | undefined;
  if (offRecord && text.trim() && !answerStopped())
    offTurns = [
      ...offTurns,
      { role: 'user' as const, text: questionPart(question, new Date()) },
      { role: 'model' as const, text },
    ].slice(-OFF_TURNS_KEPT * 2);
  // Kept like every answer (recordExchange): the chat turn, the last exchange, the picture it was
  // about (for a follow-up) and what "that" can mean. A step of a plan or a task is read at its end.
  recordExchange({
    q: question,
    a: text,
    offRecord,
    chat: offRecord
      ? true
      : { promptChars, notes: appNotes || undefined, tokens: stats.contextTokens },
    photo: image,
    view: lookNow && !!image && recall?.mode !== 'recall' && liveNow(),
    kind: opts?.attachedFile
      ? `file ${opts.attachedFile.name}`
      : image
        ? photoNow
          ? 'photo sent in the chat'
          : 'picture looked at'
        : 'answer',
    routine: !!opts?.routine,
    stopped: answerStopped(),
    noReferent: !!opts?.agentStep || !!opts?.inTask,
  });
  if (!offRecord) {
    const reason = idleBefore ? 'idle' : conv.compactReason(Date.now(), question);
    if (reason) compactChat(reason);
    scheduleIdleCompaction();
    if (saveHere)
      momentId =
        (await // A live look is kept with the frame it was answered from, so "what was that tree you
        // told me about" finds the exchange and its picture later.
        rememberKept(question, text, photoNow ?? liveFrame).catch(() => undefined)) ?? undefined;
  }

  // An answer drawn from a heard line: that line's recording, to play. The model says which
  // line it used, if any (only lines that were in the prompt), after the answer is shown.
  // The same check says where an answer from memory came from: the note it used is shown under
  // it as a source line (answer-source.ts). Not for an answer written from the web (its sources
  // are shown already), one stopped part-way, or a routine's.
  if (
    notes &&
    !web.length &&
    !answerStopped() &&
    !opts?.routine &&
    (opts?.onFound || opts?.onSource)
  ) {
    const show = noteClipShown(!!recall?.media, wantsRecording) ? opts.onFound : undefined;
    const showSource = opts.onSource;
    // No play button when the sorter read the request as no question about the owner's
    // memories: with Listen on, heard lines sit in the notes of every question.
    const clipWanted = clipCheckWanted({ memoryWanted, web: false });
    const given = givenNotes(facts.slice(0, FACT_LIMIT), sources);
    void usedNote(question, text, given, askUsedClip).then((used) => {
      console.log(`[source] answer drawn from ${used ? 'a note' : 'no note'} of ${given.length}`);
      if (!used) return;
      showSource?.(sourceOf(used), used);
      const clip = 'moment' in used && clipWanted ? clipOf(used.moment) : undefined;
      if (clip) show?.(clip);
    });
  }

  // Pictures are stored and none that could answer was looked at: an answer in words that leaves a
  // question about something seen open is read for it in the background, however the question was
  // sorted, and the pictures are looked through (sight-claim.ts putRight, look-back.ts). So is one
  // written from what a tool read (the record of what Sidekick did answered "no record of you
  // picking anything up"), and one from the last view alone, with no camera open ("I don't see a red
  // box in the image", 28 Dec): the thing may be in a picture before it.
  const behind = readBehind({
    tool: ranAction ? 'acted' : ranToolName ? 'read' : 'none',
    picture:
      recall?.mode === 'recall'
        ? 'other'
        : !image
          ? 'none'
          : image === chatShot?.path
            ? 'chat'
            : lookNow && !!liveFrame && !liveNow()
              ? 'last view'
              : 'other',
  });
  let fromPictures: Promise<boolean> = Promise.resolve(false);
  if (
    opts?.onCorrected &&
    picturesStored &&
    behind &&
    !aboutApp &&
    careKind !== 'support' &&
    !opts.agentStep &&
    !opts.inTask &&
    text.trim() &&
    text !== NO_ANSWER &&
    !answerStopped()
  ) {
    const said = text;
    const corrected = opts.onCorrected;
    const found = opts.onFound;
    const inChat = newChats;
    // Nothing personal is looked for or said on a locked phone.
    const gone = () => newChats !== inChat || phoneLocked();
    console.log('[ask] read behind for something seen');
    fromPictures = putRight(
      question,
      said,
      (p, system, maxTokens) =>
        askLlmInBackground(p, null, { system, maxTokens, pass: 'claim' }).then((r) => r.text),
      {
        keep: web.length > 0,
        surely: behind === 'surely',
        gone,
        look: () => {
          console.log('[ask] looking through the camera’s pictures behind the answer');
          return lookBehind(question, { spoken: !!opts.voiceAnswer, whole: opts.whole, gone });
        },
      },
    )
      .then(async (to) => {
        const r = to?.looked?.recall;
        if (r) console.log(`[ask] read behind: put right from ${r.refs.length} pictures`);
        else if (to) console.log('[ask] read behind: put right, the look could not be made');
        else console.log('[ask] read behind: stands');
        if (!to || gone()) return false;
        if (r?.chat?.length) found?.(r.chat);
        // Spoken as well when the answer was.
        corrected(to.text, to.line);
        await chooseAnswerVersion({
          question,
          at: Date.now(),
          from: { text: said, momentId },
          to: to.text,
          shown: 'same',
        });
        // A follow-up is about the picture the answer now comes from, while it is the last one.
        const picture = r?.images[0];
        if (picture && !offRecord && lastExchange?.q === question && lastExchange.a === to.text) {
          lastUsedPicture = true;
          lastFromView = false;
          noteAnswerPicture(picture, offRecord);
        }
        return true;
      })
      .catch((e) => {
        console.log(`[ask] read behind: failed, ${errorLabel(e)}`);
        return false;
      });
  }

  // If the answer couldn't give the facts asked for ("I don't know", or the open sources a lookup
  // read didn't hold them), the model says so in a short check: with Online off the browser link
  // is offered, with it on the search window opens by itself (docs/decisions/0018). Not when the
  // sorter said the answer is in the owner's memories: no web search knows their life.
  const lookedUp = onlineAllowed() && webQuery !== undefined && !looked.offline;
  if (
    opts?.onWebOffer &&
    // Never after a declined request (outward-gate.ts), nor over a helpline.
    mayGoOut(question) &&
    careKind !== 'support' &&
    !aboutApp &&
    !toolData &&
    webOfferCheckWanted({
      lookupOn: onlineAllowed(),
      // The model asked for a lookup itself: looked up, or said Online is off (with the link).
      lookupWanted: lookupWanted || webQuery !== undefined || !!looked.offAsked,
      lookedUp,
      memoryWanted,
      photo: !!image,
      queuedOffline: !!looked.offline,
      routine: !!opts.routine,
      stopped: answerStopped(),
      text,
    })
  ) {
    const onOffer = opts.onWebOffer;
    // The window opens by itself on this: a request nothing has read yet for a private person's
    // home (a tool that did not run, a news lookup) is read now, after the answer.
    const offer = async (o?: { query?: string }) => {
      const seeks = wasRead ? null : await seeksPrivateHome(question);
      if (seeks) {
        if (seeks === 'own') keepIn(question);
        else {
          barRequest(question);
          barName(await nameIn(question));
        }
        console.log('[gate] no web search offered: a private person’s home');
      }
      if (await mayAsk(o?.query ?? question, question)) onOffer(o);
    };
    // News whose newest source is not fresh enough (current-logic.ts staleNews): the answer says
    // how old it is, and the web search follows with no check (docs/decisions/0018).
    if (lookedUp && looked.stale) {
      console.log('[lookup] looked-up news not fresh enough: web search offered');
      void offer({ query: webQuery });
    } else {
      // After the answer, as a background pass: it waits for the answer to be written and spoken,
      // and the next request goes ahead of it (and stops it), never behind it. An answer put right
      // from the camera's pictures needs no web search: no search window opens on it.
      void fromPictures
        .then((put) =>
          put
            ? null
            : askLlmInBackground(webOfferPrompt(question, text), null, {
                system: WEB_OFFER_SYSTEM,
                maxTokens: WEB_OFFER_MAX_TOKENS,
                pass: 'offer',
              }),
        )
        .then((r) => {
          if (!r) return;
          const yes = wantsWebOffer(r.text);
          console.log(
            `[lookup] ${lookedUp ? 'looked-up' : 'offline'} answer: ${yes ? 'web search offered' : 'answered'}`,
          );
          if (yes) return offer(lookedUp ? { query: webQuery } : undefined);
        })
        .catch(() => {});
    }
  }

  // An answer in words to a request the sorter gave no tool ("Hush the group chat"): it is on the
  // screen already, so it is read for a claim in the background, and put right under it.
  if (
    opts?.onCorrected &&
    plainAnswer &&
    !claimHeld &&
    !toolData &&
    !aboutApp &&
    !image &&
    !web.length &&
    !offRecord &&
    !opts.routine &&
    !opts.agentStep &&
    !opts.inTask &&
    text.trim() &&
    text !== NO_ANSWER &&
    !answerStopped()
  ) {
    const said = text;
    const corrected = opts.onCorrected;
    void shownClaim(question, said, (p, system, maxTokens) =>
      askLlmInBackground(p, null, { system, maxTokens, pass: 'claim' }).then((r) => r.text),
    )
      .then(async (claims) => {
        if (!claims) return;
        console.log('[ask] the answer claimed an action no tool made: put right under it');
        const line = correction();
        const to = `${said.trimEnd()}\n\n${line}`;
        corrected(to, line);
        await chooseAnswerVersion({
          question,
          at: Date.now(),
          from: { text: said, momentId },
          to,
          shown: 'same',
        });
      })
      .catch(() => {});
  }

  // A question about the app: what the answer left out about a download its feature waits on.
  if (aboutApp && text.trim()) {
    try {
      const notes = needNotes(text, guideState());
      if (notes.length) text = `${text.trimEnd()}\n\n${notes.join(' ')}`;
    } catch {
      // The state could not be read: the answer stands as it is.
    }
  }

  // Where a photo was taken: the clues the answer names, then the Lens offer (a tap sends it).
  if (image) {
    const offered = withLensOffer(question, text);
    if (offered !== text) {
      text = offered;
      onText(text);
    }
  }

  return {
    text,
    usedPhoto: image,
    sources,
    ms: stats.totalMs,
    ttftMs: stats.ttftMs,
    web,
    webQuery,
    webLink:
      !looked.offline &&
      !image &&
      // Online, every answer that searched offers the browser: a lookup that found pages may
      // still not hold the answer (a clarifying question with two sources and no link: Pixel 5,
      // 15 Dec).
      (onlineAllowed() ? !!webQuery : lookupWanted || !!looked.offAsked),
    waitingOnline: (looked.offline && !offRecord) || undefined,
    // About one of Sidekick's settings: a button that opens its page, whatever the words say.
    ...(aboutApp && aboutSetting ? { link: settingLink(aboutSetting) } : {}),
    momentId,
    media: recall?.chat?.length ? recall.chat : wantsRecording ? speechClipFor(sources) : undefined,
  };
}

/** The app puts the pictures it found under the answer: told, or the model said that it cannot
 * show any (Pixel 5, 27 Dec). */
const PICTURE_SHOWN = 'The app shows the picture to me under your answer.\n';

/**
 * The camera's pictures looked through for [question] behind an answer that left it open
 * (look-back.ts): the same steps as a look the sorter chose, each a background pass that the
 * person's next question stops.
 */
function lookBehind(question: string, o: { spoken: boolean; whole?: string; gone: () => boolean }) {
  const ask: LookAsk = async (prompt, imagePath, how) => {
    const { text } = await askLlmInBackground(prompt, imagePath, { ...how, pass: 'look' });
    // Stop ends the pass running now with what it wrote: half an answer is none.
    if (answerStopped()) throw new Error('stopped');
    return text;
  };
  return lookBack(question, {
    ask,
    gone: o.gone,
    fill: async (a) =>
      (
        await fillTool(question, 'look', {
          ask: (prompt, system, maxTokens) => a(prompt, null, { system, maxTokens }),
        })
      )?.args,
    recall: (look, a) => recallContext(question, look, depsAsking(a)),
    write: async (r, a) => {
      const picture = r.images[0] ?? null;
      const read = ocrPromptLine(withDistances(await photoTextOrNull(picture)));
      const prompt =
        read +
        r.promptPart +
        (r.chat?.length ? PICTURE_SHOWN : '') +
        (picture ? VIEW_ANSWER_LINE + PHOTO_CLUES_LINE : '') +
        answerNotes(question, o.whole) +
        questionLineOf(r.modelQuestion ?? question, new Date(), o.spoken);
      const text = await a(prompt, picture, { system: answerSystem(), maxTokens: 400 });
      return onlyGivenNumbers(text, [question, prompt], () => currentRegion().country);
    },
  });
}

/** The live camera is on (false where it can't be read: tests, iPhone). */
function liveNow(): boolean {
  try {
    return liveCameraOn();
  } catch {
    return false;
  }
}

/**
 * Resolves once what was just put on the screen has had a frame to be drawn (a draft card), so a
 * model pass started next does not hold its drawing up. Where there are no frames (tests), at once.
 */
function afterFrame(): Promise<void> {
  return new Promise((resolve) => {
    const raf = (globalThis as { requestAnimationFrame?: (f: () => void) => unknown })
      .requestAnimationFrame;
    if (typeof raf !== 'function') return resolve();
    // A frame to lay it out and draw it, and a guard if frames stop (the app put away).
    const guard = setTimeout(resolve, 100);
    raf(() =>
      raf(() => {
        clearTimeout(guard);
        resolve();
      }),
    );
  });
}

/** The short throwaway check behind usedNote (answer-source.ts). */
const askUsedClip = (prompt: string, system: string) =>
  // After the answer, as a background pass the next request goes ahead of (see the web offer).
  askLlmInBackground(prompt, null, { system, maxTokens: 3, pass: 'source' }).then((r) => r.text);
