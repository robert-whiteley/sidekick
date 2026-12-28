import { t, tx, useLanguage } from '@/i18n';
import { onListeningByVoice } from '@/engine/quick-commands';
import { onNewChatRequest } from '@/engine/new-chat';
import { watchPageHandoff } from '@/engine/browser-handoff';
import { pendingRequests } from '@/engine/pending-request';
import { approvalWaiting, lapseApproval } from '@/engine/approvals';
import { useCameraPermissions } from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import { openSearchWindow } from './WebLookupUi';
import { mayOpenSearchWindow, webOfferMove } from '@/web/browser-logic';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  KeyboardAvoidingView,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { leadPictureFor } from '@/web/lead-picture';

import {
  AppText,
  DARK_COLORS,
  ForceScheme,
  IconButton,
  radius,
  space,
  Tappable,
  TextButton,
  useKeyboardUp,
  useScheme,
  useOnScreen,
} from '@/ui';

import { type Heard, heardLine } from '@/engine/decide-logic';

import SidekickNative from '../../../modules/sidekick-native';
import {
  answer as answerQuestion,
  type AnswerResult as Answer,
  chooseAnswerVersion,
  DEFAULT_PHOTO_QUESTION,
  forgetExchange,
  forgetLastExchange,
  leaveOffTheRecord,
  startNewChat,
} from '@/engine/assistant';
import {
  headphonesOn,
  listenMediaButton,
  listenVolumeShutter,
  openBestCamera,
  setAsking,
  watchDevices,
} from '@/engine/devices';
import { endAsk, markAsk, markTypedAsk } from '@/engine/live-context';
import {
  holdLiveCamera,
  liveCameraOn,
  onLiveCamera,
  startLiveCamera,
  stopLiveCamera,
  watchLiveCamera,
} from '@/engine/live-camera';
import { setPreviewGrab } from '@/engine/camera-preview';
import { notices } from '@/engine/notices';
import { recordFailure, recordOffers } from '@/engine/shown-state';
import { answerFailure, friendlyMessage } from '@/engine/friendly-error';
import {
  AnswerWatch,
  endsWithin,
  progressLine,
  STALL_MS,
  STALLED_PHOTO_TEXT,
  STALLED_TEXT,
  STOP_WAIT_MS,
  woundDown,
} from './answer-watch';
import { takeIntroMessage } from '@/features/onboarding/after-setup';
import { offerAssistant } from '@/features/onboarding/assistant-offer';
import {
  captionOneFrame,
  describeOnePhoto,
  noteUserActive,
  yieldToQuestion,
} from '@/engine/describe-photos';
import {
  ASSIST_KEY,
  entryReady,
  type EntryRequest,
  HANDS_FREE_MAX_MS,
  parseScreenGrab,
  SCREEN_MAX_AGE_MS,
  screenStaysAfter,
  SCREEN_QUESTION,
  SHARED_QUESTION,
  type ScreenGrab,
  screenNote,
  screenQuestion,
} from '@/engine/entry-points';
import { openInterpreterShortcut } from '@/engine/interpreter';
import {
  configureListening,
  isListening,
  resumeListening,
  askMicPermission,
  startListening,
  stopListening,
} from '@/engine/listen';
import { inferFactsIfIdle, stopFactInference } from '@/engine/fact-inference';
import { inferFollowupsIfIdle, stopFollowupInference } from '@/engine/followup-inference';
import { inferNamesIfIdle, stopNameInference } from '@/engine/name-inference';
import { stopConversationNotes, updateConversationNotes } from '@/engine/conversation-notes';
import { stopTranslateHeard, translateHeardIfIdle } from '@/engine/translate-heard';
import { driveBackupIfDue } from '@/engine/drive-backup-schedule';
import {
  answerOver,
  cancelLlm,
  ensureLlm,
  holdBackground,
  holdSideReads,
  lastSignOfLife,
  readingPromptIn,
  releaseBackground,
  releaseSideReads,
  stopAnswer,
} from '@/engine/llm';
import { GETTING_READY, THINKING } from '@/engine/progress';
import { stopResearch } from '@/web/research';
import { stopPicture } from '@/engine/picture';
import { readBackDone } from '@/engine/actions';
import { startFollowupNotifications } from '@/engine/followup-notify';
import { setRoutineUi } from '@/engine/routines';
import { routineLabel } from '@/engine/routines-logic';
import {
  handsFreeOn,
  haptic,
  hapticsForDrafts,
  noteHeadsetAsk,
  watchIncoming,
} from '@/engine/hands-free';
import { captionsOn } from '@/engine/captions-state';
import { READ_BACK_REPLY_MS } from '@/engine/readback-logic';
import { opensReplyWindow, replyWindowLabel } from '@/engine/reply-window';
import { getSettings, onSettingsChange, updateSettings } from '@/engine/settings';
import { LateCorrections } from '@/engine/late-correction';
import { isSupportReply } from '@/engine/support-reply';
import { answerGiven, noteCutAnswer } from '@/engine/last-answer';
import { StreamingSpeaker } from '@/engine/speaker';
import { Conversation } from '@/engine/conversation';
import { IPHONE, platformText } from '@/engine/platform-text';
import { noteQuestion, quietNow } from '@/engine/quiet-time';
import { embedWhenIdle } from '@/memory/embed-idle';
import { indexPhotosWhenIdle } from '@/memory/gallery';
import { syncSourcesIfDue } from '@/memory/sources';
import {
  capturePhoto,
  forgetUnagreedVoices,
  ingestJournal,
  learnOwnerVoice,
  syncOwnerVoice,
} from '@/memory/store';
import { heldMessages, loadChatHistory } from './chat-history';
import { keepShown, noteRef, withoutBarredOffers } from './shown-keep';
import {
  dayHeadings,
  sessionDivider,
  loadUntilMoment,
  messageOfMoment,
  onJumpRequest,
  openingView,
  openingViewOf,
  lastTurnAt,
  offRecordDivider,
  ScrollAnchor,
  visibleFrom,
} from './fresh-view';
import { loadChatState } from '@/memory/chat-state';
import {
  FIRST_HISTORY_EXCHANGES,
  HISTORY_EXCHANGES,
  chatAsText,
  sharedCount,
  type ChatMedia,
  type ChatMessage,
  type Dictation,
  type DictationEnd,
  DICTATION_FINAL_WAIT_MS,
  DICTATION_MAX_MS,
  MIC_TAP_MAX_MS,
  pausedLongEnough,
  dictationIdle,
  type DictationTrigger,
  dictationText,
  editedDuringDictation,
  type Exchange,
  FAILED_TEXT,
  finishedAnnouncement,
  isMicTap,
  keptVersions,
  type Point,
  slidOff,
  withinMs,
  startDictation,
  lastExchange,
  handedOffHere,
  mediaForAnswer,
  postedPhotos,
  withoutPosted,
  nearBottom,
  nearTop,
  type ScrollMetrics,
  oldestSavedAt,
  partialStatus,
  patchMessage,
  shownOf,
  quietAfterBargeIn,
  settlePending,
  BARGE_WAIT_MS,
  shouldSpeak,
  withoutExchange,
  exchangeOf,
  exchangesShown,
  withoutOffRecord,
  withVersion,
  MEMORY_TICK_MS,
  nextMemoryTickMs,
} from './chat-logic';
import {
  BARGE_EVENT_MS,
  type ReadOut,
  turnOutcome,
  voiceChatIdle,
  voiceChatState,
} from './voice-chat-logic';
import { onActionStarted } from '@/engine/action-started';
import {
  askAgainOf,
  editQueued,
  enqueue,
  INTERRUPTED_TEXT,
  interruptedOf,
  type QueuedMessage,
  type StopReason,
  takeNext,
  toFront,
  editBoxText,
  sendNowEdit,
  unansweredAfter,
  withoutQueued,
  withInflight,
  withOwed,
} from './send-queue';
import { DRAFT_KEEP_MS, keepDraft, keepWaiting, keptWaiting, takeDraft } from './waiting-kept';
import { startTimes } from '@/engine/start-times';
import { whenIdle } from '@/engine/after-first-frame';
import { ChatHeader } from './ChatHeader';
import { useTasks } from '@/features/tasks/useTasks';
import { chatBridge, chatTail } from './chat-bridge';
import { LiveFrame } from './LiveFrame';
import { LiveStatus, VideoReadingRows } from './LiveStatus';
import { Composer } from './Composer';

import { LiveConversation } from './LiveConversation';
import { ListenOrb } from './ListenOrb';
import { listenCue } from '@/engine/listen-cue';
import { ListenIntro } from './ListenIntro';
import {
  quickContext as quickContextPlan,
  readLastContext,
  saveLastContext,
} from './context-logic';
import { listenIntroText, MODE_INTRO, takeListenIntro, takeModeIntro } from './listen-intro';
import { DraftCard } from './DraftCard';
import { cardSince, setRerunner } from '@/engine/continue-request';
import { type PartOutcome, skippedText } from '@/engine/multi-run';
import { Icon } from './Icon';
import type { AnswerSource, GivenNote } from '@/engine/answer-source';
import { type MessageAction, MessageBubble } from './MessageBubble';
import { shareAsPdf } from './share-chat';
import { showDialog } from '@/ui/Dialog';
import { contextOffLoses, leavingOffRecordLoses, leavingVoiceChatLoses } from './confirm-logic';
import { onTaskPost, tasks } from '@/engine/tasks';
import { isActive, openCount, tasksProgress } from '@/engine/tasks-logic';
import { NoticeItem, useNotices } from './NoticeLines';
import { latestOnly } from './latest';
import { QueuedMessages } from './QueuedMessages';
import { ScreenGrabBar } from './ScreenGrabBar';
import { ScreenCrop } from './ScreenCrop';
import { watchCalls } from '@/engine/call-voice';
import type { Box } from './screen-crop-logic';
import { NO_WORDS, screenWords, setScreenNow } from '@/engine/screen-read';
import { ReadAloud } from '@/engine/read-aloud';
import { pauseReading, setReading as setReadingControl } from '@/engine/reading-now';
import type { ReadState } from '@/engine/read-aloud-logic';
import { ReadAloudBar } from './ReadAloudBar';
import { DARK, LIGHT, OFF_RECORD } from './theme';
import { answerKey, MAX_ANSWER_CHARS } from '@/engine/app-intents-logic';
import { keepFromIntent } from '@/engine/intent-keep';
import {
  dropLeadWords,
  entryHeardNext,
  entryListenStep,
  ENTRY_SILENT_CHECK_MS,
  ENTRY_SILENT_READINGS,
  micSilenced,
  voiceLevel,
  whenInFront,
} from './entry-listen-logic';
import { useEntry } from './useEntry';
import { supersededByPhoto } from '@/engine/chat-photo-follow';
import {
  keepableShare,
  type SharedItem,
  sharedComposerText,
  sharedKind,
  watchShares,
} from '@/engine/share-in';
import { savedReply } from '@/engine/capture-tool';
import { saveCapture } from '@/memory/capture';
import type { CaptureInput } from '@/memory/capture-logic';
import { isSharedBackup } from '@/backup/backup-logic';
import {
  answerShared,
  attachmentFor,
  cancelRecording,
  finishRecording,
  pickAttachment,
  recordingStatus,
  resumeRecordings,
  shareSheet,
  watchRecordings,
} from '@/engine/shared-doc';
import { fileGist, fileMatchesPart, type Attachment } from '@/engine/shared-doc-logic';
import { askCameraState, setAskShot, setShooter } from '@/engine/ask-camera';
import {
  clipName,
  clipSeconds,
  countdown,
  MAX_TIMER_S,
  type ShotAsk,
} from '@/engine/ask-camera-logic';
import { fileFromAttachment } from '@/engine/attached-file';
import { readInputs } from '@/engine/many-inputs';
import { type ChatInput, MAX_INPUTS } from '@/engine/many-inputs-logic';
import type { FileAsk } from '@/engine/save-as';
import { integrationsNative } from '@/integrations/native';
import { alsoSaveTakenPhoto } from '@/features/media/save-to-gallery';
import { AskCameraView, type AskCameraHandle } from './AskCameraView';
import { AttachmentBar, ComposerAttachments, TextResultActions } from './AttachmentBar';
import {
  type ComposerPhoto,
  composerChips,
  inputsToSend,
  questionForEmpty,
  roomForMore,
  sentSet,
  type Waiting,
  waitingNow,
  type SentFile,
  sentFile,
  sentPhoto,
} from './composer-attachments';
import { errorLabel, logLabel } from '@/engine/log';

type Phase = 'idle' | 'loading' | 'thinking' | 'answering';

/** The first-run hello with three things to try (a notice card): gone once a message is sent. */
const INTRO_NOTICE = 'intro';

/** How the listening ends, shown beside "Listening 0:12" above the field. */
const MIC_HINT = {
  tap: tx('Tap the mic when done'),
  hold: tx('Let go when done'),
  /** Dictating into the field: the mic is the Send arrow, with Stop dictating beside it. */
  send: tx('Tap Send when done'),
  release: tx('Let go to send, slide away to keep'),
  /** Voice chat: a pause ends your turn. */
  voiceChat: tx('Pause when done'),
};

const stripFile = (uri?: string) => uri?.replace(/^file:\/\//, '') ?? null;
/** The preview needs about this long to change between photos and filming. */
const MODE_SETTLE_MS = 1000;

/**
 * Try again on [x]: the words it was asked with, shown as before (Ask about this keeps its label),
 * and the photo it was sent with.
 */
const againOf = (x: Exchange) => ({
  text: x.question.asked ?? x.question.text,
  replace: x,
  photo: sentPhoto(x.question.media, (p) => SidekickNative.fileExists(p)),
  ...(x.question.asked ? { label: x.question.text } : {}),
  ...(x.question.where ? { where: x.question.where } : {}),
  ...(x.question.setting ? { setting: x.question.setting } : {}),
});

/** Why the answer to a question asked aloud is not said aloud ([enabled]: spoken answers on). */
function notSpokenWhy(enabled: boolean): string {
  if (!enabled) return 'spoken answers are off';
  return 'speaking is not allowed now';
}

/** Tells a screen reader (TalkBack, VoiceOver) a line, e.g. that the answer has finished. */
/** The status line while Listen waits for its wake phrase. */
const listenStatus = () => t('Listening for “{phrase}”', { phrase: getSettings().wakePhrase });

function announce(line: string) {
  if (!line) return;
  try {
    AccessibilityInfo.announceForAccessibility(line);
  } catch {
    // No screen reader API (tests).
  }
}

/** The main screen: one continuous chat; the camera opens only while it is in use. */
export function AskScreen({
  entry = null,
  onEntryHandled,
}: {
  /** Opened from the Quick Settings tile, widget or phone assistant. */
  entry?: EntryRequest | null;
  onEntryHandled?: () => void;
} = {}) {
  const [permission, requestPermission] = useCameraPermissions();
  useLanguage();
  // Live camera memory: runs natively (also with the view closed) until stopped.
  // Only the chat sets the status bar while it is on screen; other pages use the app-wide one.
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const [live, setLive] = useState(liveCameraOn);
  const [useCamera, setUseCamera] = useState(false);
  // Words typed and not sent before a short absence are back in the box (waiting-kept.ts).
  const [question, setQuestionState] = useState(takeDraft);
  // The words in the box right now. Send reads them here and empties the box in the same step, so
  // a second press handled before the screen has drawn again (a fast double tap) finds nothing
  // left to send. Read from the drawn `question`, it sent the same words again as a second turn.
  const questionRef = useRef(question);
  const setQuestion = useCallback((next: string | ((cur: string) => string)) => {
    questionRef.current = typeof next === 'function' ? next(questionRef.current) : next;
    setQuestionState(questionRef.current);
  }, []);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // Background tasks (engine/tasks.ts): what ends or needs the user comes into this chat as the
  // task's compact line, with its answer or its card under it, tagged with the task's name.
  const taskList = useTasks(false).list;
  useEffect(
    () =>
      onTaskPost((p) =>
        setMessages((m) => [
          ...m,
          {
            id: p.id,
            role: 'assistant',
            // Handed off here: the line that the removed done chip carried is the result's words.
            text: p.text || (handedOffHere(m, p.taskId) ? p.line : ''),
            at: p.at,
            // The handoff words already carry the task's one element, which turns to done by
            // itself: a second chip here would say it twice.
            ...(handedOffHere(m, p.taskId)
              ? {}
              : {
                  taskDone: {
                    id: p.taskId,
                    name: p.name,
                    line: p.line,
                    state: p.failed ? 'failed' : p.kind === 'needs' ? 'needs' : 'done',
                  },
                }),
            ...((p.answer as { draftId?: string } | undefined)?.draftId
              ? { draftId: (p.answer as { draftId: string }).draftId }
              : {}),
            ...(p.sources?.length
              ? {
                  web: p.sources.map((s) => ({
                    name: s.title,
                    title: s.title,
                    url: s.url,
                    text: '',
                  })),
                }
              : {}),
          } as ChatMessage,
        ]),
      ),
    [],
  );
  const messagesRef = useRef(messages);
  // Flipping an answer's versions saves the one shown (chooseAnswerVersion), one flip at a time;
  // Try again waits for it, so it takes back the version that is stored.
  const versionWorkRef = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  /** Edit: the last exchange whose question is back in the box; sending replaces it. */
  const [editing, setEditingState] = useState<Exchange | null>(null);
  const editingRef = useRef<Exchange | null>(null);
  const setEditing = (x: Exchange | null) => {
    editingRef.current = x;
    setEditingState(x);
  };
  const [status, setStatus] = useState('');
  /** A share the user may keep with "Remember this" (the inbox in Memory). */
  const [keepable, setKeepable] = useState<CaptureInput | null>(null);
  /** The answer being written, before its first words: its step, shown inside its bubble. */
  const [progress, setProgress] = useState('');
  /** The saved chat has been read in (no greeting flashes up before it). */
  const [historyReady, setHistoryReady] = useState(false);
  /**
   * A clean view (fresh-view.ts): what was said before this time is not shown (it is still in
   * the model's chat and in memory) until "Earlier conversation" is tapped. Null: all shown.
   */
  const [freshFrom, setFreshFromState] = useState<number | null>(null);
  const freshFromRef = useRef<number | null>(null);
  /** Where this conversation began after a pause: a divider marks it once earlier chat is shown. */
  const [sessionStart, setSessionStart] = useState<number | null>(null);
  const setFreshFrom = (v: number | null) => {
    if (v !== null) setSessionStart(v);
    freshFromRef.current = v;
    setFreshFromState(v);
  };
  /** The message just jumped to, marked for a moment. */
  const [marked, setMarked] = useState<string | null>(null);
  const messageViews = useRef(
    new Map<
      string,
      {
        measureLayout: (to: never, ok: (x: number, y: number) => void, fail: () => void) => void;
      } | null
    >(),
  );
  /** Older history: whether more may be there, and a load is running. */
  const olderRef = useRef({ more: true, loading: false });
  /** The chat is at (or near) its end: new words keep it there. Scrolled up, it stays put. */
  const followRef = useRef(true);
  /** The chat has been drawn once with its history: later growth scrolls with animation. */
  const openedRef = useRef(false);
  /** The user's finger (or its fling) is moving the chat, not a programmatic scroll. */
  const draggingRef = useRef(false);
  const [showJump, setShowJump] = useState(false);
  /** New chat was chosen while answering: it starts when that answer has ended. */
  const newChatAfterRef = useRef(false);
  const [phase, setPhase] = useState<Phase>('loading');
  const [listening, setListening] = useState(isListening());
  const [holding, setHoldingState] = useState(false);
  const holdingRef = useRef(false);
  const setHolding = (v: boolean) => {
    holdingRef.current = v;
    setHoldingState(v);
  };
  const [capturing, setCapturing] = useState(false);
  const [offRecord, setOffRecordState] = useState(false);
  /** When Off the record began (its divider says so); null while it is off. */
  const [offStart, setOffStart] = useState<number | null>(null);
  const offRecordRef = useRef(false);
  /** The answer being read out (its bubble shows a mute button). */
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const speakingIdRef = useRef<string | null>(null);
  speakingIdRef.current = speakingId;
  /** The header's speaker button shows the "Speak answers" setting, whoever changes it. */
  const [speakOn, setSpeakOn] = useState(() => !!getSettings().speakAnswers);
  useEffect(() => onSettingsChange((s) => setSpeakOn(!!s.speakAnswers)), []);
  const [webUsed, setWebUsed] = useState(false);
  const captureRef = useRef<{
    photo: Promise<string | null>;
    at: number;
    mic: Promise<boolean>;
  } | null>(null);
  const camera = useRef<AskCameraHandle>(null);
  // The self-timer's seconds left, and whether a clip is being filmed (AskCameraView).
  const [shotCount, setShotCount] = useState<number | null>(null);
  const [filming, setFilming] = useState(false);
  const [clipMute, setClipMute] = useState(false);
  // A photo from the shutter waits here for Use photo or Retake (the camera stays open).
  const [reviewing, setReviewing] = useState<string | null>(null);
  const shootingRef = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const speaker = useRef<StreamingSpeaker | null>(null);
  /** Corrections of answers already spoken, said as well (late-correction.ts). */
  const lateRef = useRef(new LateCorrections());
  const sayLateRef = useRef((line: string) => {
    const late = new StreamingSpeaker(true);
    speaker.current = late;
    late.finish(line);
  });
  /** The answer being read out now, and the finished one waiting behind it (Android). */
  const readingRef = useRef<ReadOut | null>(null);
  const heldRef = useRef<ReadOut | null>(null);
  /** The voice was just stopped for an answer that could not wait: its own stop event is passed over. */
  const interruptedRef = useRef(false);
  /** An answer whose voice was stopped by talking over it: marked, and kept to be said again. */
  const cutReading = useCallback((r: ReadOut | null, over: boolean) => {
    if (!r) return;
    if (over) noteCutAnswer(r.text);
    setMessages((m) => patchMessage(m, r.id, { stopped: true }));
    keepShown(r.momentId, { stopped: true }, r.q);
  }, []);
  /** Something new stops the voice: an answer that waited behind it is not read, and says so. */
  const dropHeld = useCallback(
    (cutOver = false) => {
      // Talked over, the answer being read is still wanted: onBargeIn marks it (next event).
      if (!cutOver) readingRef.current = null;
      if (!speaker.current?.held) return;
      speaker.current.drop();
      console.log(`[voice] the answer waiting for the voice is not read out`);
      cutReading(heldRef.current, false);
      heldRef.current = null;
    },
    [cutReading],
  );
  // A screen read aloud with Pause, Back and Skip (engine/read-aloud.ts).
  const reader = useRef<ReadAloud | null>(null);
  const [reading, setReading] = useState<ReadState | null>(null);
  const startReader = (text: string) => {
    reader.current?.stop();
    const r = new ReadAloud(
      text,
      () => {
        speaker.current?.stop();
        const sp = new StreamingSpeaker(true);
        speaker.current = sp;
        return sp;
      },
      () => getSettings().speechRate ?? 1,
    );
    reader.current = r;
    r.subscribe(setReading);
    // Spoken or typed "pause", "next part", "go back" reach it through the reading tool.
    setReadingControl(r);
    r.start();
  };
  useEffect(
    () => () => {
      reader.current?.stop();
      setReadingControl(null);
    },
    [],
  );
  /** A spoken answer is still being said: background passes are held until the voice is idle. */
  const awaitingVoiceRef = useRef(false);
  const busyRef = useRef(true);
  /** An answer given up on (nothing happened for STALL_MS) that has not ended yet. */
  const windingRef = useRef<Promise<void> | null>(null);
  /** A Shortcut waiting for the answer to this question (app-intents-logic.ts answerKey). */
  const intentReplyRef = useRef<{ token: string; q: string } | null>(null);
  const askRef = useRef<(q: string, followUp?: boolean, heard?: Heard) => void>(() => {});
  /** Sends what is in the composer, as the Send button does (a typed question, not a spoken one). */
  const sendTypedRef = useRef<() => void>(() => {});
  // A routine run shown like a question (routines.ts): its label and "routine" mode for ask().
  const routineRef = useRef<{ label: string } | null>(null);
  const routineAskRef = useRef<(q: string) => Promise<void>>(async () => {});
  // Spoken back-and-forth: follow-ups keep the chat; one heard mid-answer waits for it to stop.
  const conversation = useRef(new Conversation());
  // Sent while answering (typed, said or from the wake word): waits its turn (send-queue.ts).
  // Those the last open never started on are back, asked in turn once the model is ready
  // (waiting-kept.ts); each change is kept, so one that has started is never asked twice.
  const keptAtOpen = useRef<QueuedMessage[] | null>(null);
  if (!keptAtOpen.current) keptAtOpen.current = keptWaiting();
  const [queue, setQueueState] = useState<QueuedMessage[]>(() => askAgainOf(keptAtOpen.current!));
  const queueRef = useRef<QueuedMessage[]>(queue);
  // The message being asked until its answer begins: kept with the waiting ones, so a kill while
  // the model is still getting ready (or reading the prompt in) loses nothing; it is asked again
  // by the next open. Once words come, the answer is the chat's own and it is let go.
  const inflightRef = useRef<QueuedMessage | null>(null);
  const keepAll = () => keepWaiting(withInflight(inflightRef.current, queueRef.current));
  const setInflight = (m: QueuedMessage | null) => {
    if (!m && !inflightRef.current) return;
    inflightRef.current = m;
    keepAll();
  };
  // An action started for the message being asked: it must never be asked again after a restart.
  useEffect(
    () =>
      onActionStarted(() => {
        if (!inflightRef.current || inflightRef.current.acted) return;
        inflightRef.current = { ...inflightRef.current, acted: true };
        keepAll();
      }),

    [],
  );
  // What the last open was asking when its action had started: said once, and not asked again.
  useEffect(() => {
    if (interruptedOf(keptAtOpen.current ?? []).length) {
      console.log('[ask] an interrupted message with a started action is not asked again');
      notices.post({ key: 'ask-interrupted', kind: 'info', text: t(INTERRUPTED_TEXT) });
    }
    keepAll();
  }, []);
  const setQueue = (f: (q: QueuedMessage[]) => QueuedMessage[]) => {
    queueRef.current = f(queueRef.current);
    setQueueState(queueRef.current);
    keepAll();
  };
  /** The queued message whose text is in the box: it doesn't start until the edit ends. */
  const [editingQueued, setEditingQueuedState] = useState<string | null>(null);
  const editingQueuedRef = useRef<string | null>(null);
  const setEditingQueued = (id: string | null) => {
    editingQueuedRef.current = id;
    setEditingQueuedState(id);
  };
  /** How the answer being written was stopped (Stop, or Send now on a queued message). */
  const stopReasonRef = useRef<StopReason>(null);
  /** Questions stopped by Send now before a word of their answer: asked with the next one. */
  const owedRef = useRef<string[]>([]);
  /** The owner talked over the answer: what they say goes first. */
  const bargedRef = useRef(false);
  /** The latest answer's bubble (the one a barge-in stops). */
  const lastReplyRef = useRef<string | null>(null);
  /**
   * After a barge-in, waiting for what is said next: if no question comes (cut off, too short,
   * not heard), the chat says so instead of leaving nothing.
   */
  const bargeWaitRef = useRef<{ timer: ReturnType<typeof setTimeout>; replyId: string | null }>(
    null,
  );
  const bargeQuietRef = useRef<() => void>(() => {});
  const clearBargeWait = useCallback(() => {
    if (bargeWaitRef.current) clearTimeout(bargeWaitRef.current.timer);
    bargeWaitRef.current = null;
  }, []);
  const armBargeWait = useCallback(
    (replyId: string | null) => {
      clearBargeWait();
      bargeWaitRef.current = {
        timer: setTimeout(() => bargeQuietRef.current(), BARGE_WAIT_MS),
        replyId,
      };
    },
    [clearBargeWait],
  );
  const pumpRef = useRef<() => void>(() => {});
  const loadOlderRef = useRef<() => void>(() => {});
  const askElsewhereRef = useRef<
    (text: string, extra?: { label?: string; where?: string; setting?: string }) => void
  >(() => {});
  // The other pages' Ask Sidekick bar sends through this chat and shows its latest exchange.
  useEffect(() => {
    chatBridge.setSender((text, extra) => askElsewhereRef.current(text, extra));
    return () => chatBridge.setSender(null);
  }, []);
  const stopRef = useRef<(why: 'stop' | 'now') => void>(() => {});
  const [screen, setScreen] = useState<ScreenGrab | null>(null);
  const [cropping, setCropping] = useState(false);
  // A shared file, recording, web page or selected text the next questions are about.
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const attachmentRef = useRef<Attachment | null>(null);
  useEffect(() => {
    attachmentRef.current = attachment;
  }, [attachment]);
  // Waiting in the composer until Send (composer-attachments.ts): a photo, or the attachment
  // above while it hasn't been sent yet (sent, it stays as what the next questions are about).
  const [photo, setPhotoState] = useState<ComposerPhoto | null>(null);
  const photoRef = useRef<ComposerPhoto | null>(null);
  const setPhoto = useCallback((p: ComposerPhoto | null) => {
    photoRef.current = p;
    setPhotoState(p);
  }, []);
  // More things waiting beside it: several photos and files go with one message.
  const [more, setMoreState] = useState<Waiting[]>([]);
  const moreRef = useRef<Waiting[]>([]);
  const setMore = useCallback((list: Waiting[]) => {
    moreRef.current = list;
    setMoreState(list);
  }, []);
  const [filePending, setFilePendingState] = useState(false);
  const filePendingRef = useRef(false);
  const setFilePending = useCallback((on: boolean) => {
    filePendingRef.current = on;
    setFilePendingState(on);
  }, []);
  const [cameraReady, setCameraReady] = useState(false);
  // What the screen shows besides the messages, for the help tool's "screen" part.
  useOnScreen('chat:status', status && `Status line under the messages: ${status}`);
  useOnScreen(
    'chat:progress',
    progress && `Step shown inside the answer being written: ${progress}`,
  );
  useOnScreen(
    'chat:editing',
    editingQueued
      ? 'Banner above the field [Cancel]: Editing a queued message: it waits until you send.'
      : editing &&
          'Banner above the field [Cancel]: Editing your last question: sending replaces it and its answer.',
  );
  useOnScreen(
    'chat:attachment',
    attachment && !filePending
      ? `Bar above the field: ${attachment.kind} "${attachment.name}" attached to the next message`
      : screen && 'Bar above the field: a screenshot of another screen waits for a question',
  );
  useOnScreen('chat:listening', listening && 'Hearing is on (Context button at the top)');
  useOnScreen('chat:live', live && 'The live camera is on above the chat');
  // Opened hands-free (tile, widget, assistant) or the mic was tapped: a tap, or a timeout, ends it.
  const handsFree = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdEndRef = useRef<(end?: DictationEnd) => void | Promise<void>>(() => {});
  const holdStartRef = useRef<(free?: boolean, maxMs?: number) => void>(() => {});
  // The screen goes away: a mic left listening has no timer left behind.
  useEffect(
    () => () => {
      if (handsFree.current) clearTimeout(handsFree.current);
    },
    [],
  );
  /** A draft read aloud: when the voice ends, its countdown starts and the mic opens for the answer. */
  const readBackRef = useRef<string | null>(null);
  /** The voice was stopped by the person: its end opens no microphone (see onVoiceIdle). */
  const userStoppedVoiceRef = useRef(false);
  /** Voice chat does not start listening again until the person asks (after they stopped the voice). */
  const voiceChatQuietRef = useRef(false);
  // Driving / walking: bigger buttons, answers spoken, drafts read back.
  const [handsFreeMode, setHandsFreeMode] = useState(() => handsFreeOn());
  /**
   * The current mic press: when and where it started, and whether it ends the listening (the
   * mic, or the Send arrow it turned into, pressed while listening).
   */
  const micPress = useRef<{ start: number; at: Point; end?: boolean } | null>(null);
  /** A dictation is being sent: waiting for its final words (Send is not pressed twice). */
  const dictationSendingRef = useRef(false);
  /** The composer is being sent by the mic (tap → Send, or hold and let go): asked as spoken. */
  const voiceSendRef = useRef(false);
  /**
   * The listening opened by an entry (assist key, tile, widget), not by a press of the mic: it
   * dictates into the field, asks only a real utterance after a pause, and stops for good once
   * the person types or taps into the field (entry-listen-logic.ts).
   */
  const entryListenRef = useRef(false);
  /**
   * The entry's microphone levels since it opened, watched once for silenced audio (Android gives
   * an app that opened the mic before it was in front only zeros): reopened at most once.
   */
  const entryMicRef = useRef<{
    since: number;
    levels: number[];
    checked: boolean;
    /** The quietest level since it opened: a voice is well above it (voiceLevel). */
    floor?: number;
  }>({
    since: 0,
    levels: [],
    checked: true,
  });
  /** The composer's mic is dictating: heard words go into the field, nothing is sent. */
  const dictationRef = useRef<Dictation | null>(null);
  /** Microphone access was given in this session: later presses start with no wait. */
  const micAllowedRef = useRef(false);
  /** Counts listenings: a start still waiting for the permission gives up once it has ended. */
  const holdSeqRef = useRef(0);
  /** The native microphone is recording for the current listening. */
  const pttOnRef = useRef(false);
  /** When the mic opened, how it ends (the line above the field) and whether it dictates. */
  const [mic, setMic] = useState<{ since: number; hint: string; dictate: boolean }>({
    since: 0,
    hint: MIC_HINT.tap,
    dictate: false,
  });
  /** The current listening's words: when it began, and when they last changed. */
  const heardRef = useRef<{
    startedAt: number;
    firstWordAt: number | null;
    lastWordAt: number | null;
    text: string;
    leadWords?: number;
    lastVoiceAt?: number | null;
    readyAt?: number | null;
  }>({
    startedAt: 0,
    firstWordAt: null,
    lastWordAt: null,
    text: '',
  });
  // "Stop listening by itself when I pause" (Settings › Assistant, off by default): a tapped mic
  // ends once no new word has come for a few seconds. Holding the mic ends on release as ever.
  useEffect(() => {
    if (!holding) return;
    const t = setInterval(() => {
      if (!pttOnRef.current) return;
      if (entryListenRef.current) {
        const watch = entryMicRef.current;
        const openedMs = Date.now() - watch.since;
        if (!watch.checked && micSilenced(watch.levels, openedMs)) {
          // Only zeros came: the microphone is opened again, now that the app is in front.
          watch.checked = true;
          console.log('[listen] entry mic gave only silence: opened again');
          pttOnRef.current = false;
          void SidekickNative.pttStop()
            .catch(() => null)
            .then(() => {
              if (!entryListenRef.current || !holdingRef.current) return;
              heardRef.current = {
                startedAt: Date.now(),
                firstWordAt: null,
                lastWordAt: null,
                text: '',
                readyAt: heardRef.current.readyAt ?? null,
              };
              SidekickNative.pttStart();
              pttOnRef.current = true;
            });
          return;
        }
        // Real sound came in the watched stretch: the microphone is trusted from now on.
        if (openedMs >= ENTRY_SILENT_CHECK_MS && watch.levels.length >= ENTRY_SILENT_READINGS)
          watch.checked = true;
        // Speech-to-text is let go after a quiet while and loads again with the listening: the
        // give-up time counts from when it can hear (entry-listen-logic.ts).
        if (heardRef.current.readyAt === null && SidekickNative.speechAsrReady?.() !== false)
          heardRef.current = { ...heardRef.current, readyAt: Date.now() };
        const step = entryListenStep({ heard: heardRef.current, now: Date.now(), engaged: false });
        if (step === 'wait') return;
        console.log(`[listen] entry listening end: ${step}`);
        entryListenRef.current = false;
        holdEndRef.current(step === 'send' ? 'release' : 'keep');
        return;
      }
      // A dictation always ends when quiet (the words stay); other taps only with the setting.
      if (dictationRef.current && dictationIdle({ ...heardRef.current, now: Date.now() })) {
        console.log('[listen] dictation end: trigger=idle');
        holdEndRef.current();
        return;
      }
      if ((!getSettings().micStopsOnPause && !voiceChatRef.current) || !handsFree.current) return;
      if (
        pausedLongEnough({
          ...heardRef.current,
          now: Date.now(),
          voiceChat: voiceChatRef.current,
        })
      )
        holdEndRef.current();
    }, 250);
    return () => clearInterval(t);
  }, [holding]);
  /** Listen is being switched on (the native state follows in a moment). */
  const listenStartingRef = useRef(false);
  /** The first time Listen is switched on: what it does and where its notes go. */
  const [listenIntro, setListenIntro] = useState(false);
  /** First use of voice chat or the live camera: what it is, once (listen-intro.ts). */
  const [modeHint, setModeHint] = useState<string | null>(null);
  const noticeList = useNotices();
  // Undone from the status line (app-settings.ts report): the change is gone, and its line in the
  // chat with it. An Undo that failed, or that waits for Approve, leaves the line: it holds.
  useEffect(() => {
    const undone = (x: ChatMessage) =>
      !!x.after && noticeList.some((n) => n.key === `${x.after}:done`);
    setMessages((m) => (m.some(undone) ? m.filter((x) => !undone(x)) : m));
  }, [noticeList]);
  const dark = useScheme() === 'dark' || offRecord;
  // The keyboard covers the home indicator / navigation bar, so no room is kept for it then.
  const keyboardUp = useKeyboardUp();
  const theme = offRecord ? OFF_RECORD : dark ? DARK : LIGHT;
  // A theme switch redraws every message: the chat stays where it was (at the latest message
  // when it was following), not wherever the redraw leaves it (owner's phone, 30 Nov).
  const scrollYRef = useRef(0);
  const contentHRef = useRef(0);
  const anchor = useRef(new ScrollAnchor()).current;
  /** Keeps what is on screen in place while earlier messages are added above it. */
  const holdView = () => {
    followRef.current = false;
    anchor.hold(scrollYRef.current, contentHRef.current);
    setTimeout(() => anchor.cancel(), 2000);
  };
  const darkBefore = useRef(dark);
  useEffect(() => {
    if (darkBefore.current === dark) return;
    darkBefore.current = dark;
    const y = scrollYRef.current;
    const keep = () =>
      followRef.current
        ? scroll.current?.scrollToEnd({ animated: false })
        : scroll.current?.scrollTo({ y, animated: false });
    // After the redraw is laid out (twice: Android lays the new colours out a frame later).
    let b = 0;
    const a = requestAnimationFrame(() => {
      keep();
      b = requestAnimationFrame(keep);
    });
    return () => {
      cancelAnimationFrame(a);
      cancelAnimationFrame(b);
    };
  }, [dark]);

  /** The header's Off the record button: leaving asks first when work in it would be lost. */
  const requestOffRecord = (on: boolean) => {
    if (
      !on &&
      offRecordRef.current &&
      leavingOffRecordLoses({
        answering: busyRef.current && offRecordRef.current,
        queue: queueRef.current,
        tasks: tasks().map((x) => ({ offRecord: x.offRecord, active: isActive(x.state) })),
      })
    ) {
      showDialog(
        t('Leave off the record?'),
        t('Something is still running here. Leaving ends this chat and nothing from it is kept.'),
        [
          { text: t('Cancel'), style: 'cancel' },
          { text: t('Leave'), style: 'destructive', onPress: () => setOffRecord(false) },
        ],
      );
      return;
    }
    setOffRecord(on);
  };
  const setOffRecord = (on: boolean) => {
    offRecordRef.current = on;
    setOffRecordState(on);
    setOffStart(on ? Date.now() : null);
    // Off the record: what is heard isn't kept as audio either.
    try {
      SidekickNative.audioSaveEnabled(!on);
    } catch {
      // Older native build.
    }
    // What was said Off the record disappears with it.
    if (!on) {
      setMessages(withoutOffRecord);
      setQueue(withoutOffRecord);
      leaveOffTheRecord();
    }
  };

  // Going behind another app: the words typed and not sent are kept for a short absence.
  useEffect(() => {
    startTimes.mark('chat on screen');
    const sub = AppState.addEventListener('change', (st) => {
      // Kept as they are at every change of state; a send or an emptied box clears them.
      if (st !== 'active') keepDraft(editingQueuedRef.current ? '' : questionRef.current);
    });
    return () => sub.remove();
  }, []);

  // Words typed and not sent survive the app being killed, not only a short absence: written a
  // moment after the last key (waiting-kept.ts), cleared by a send or an emptied box. Off the
  // record nothing is kept.
  useEffect(() => {
    const t = setTimeout(
      () => keepDraft(editingQueuedRef.current || offRecordRef.current ? '' : question),
      DRAFT_KEEP_MS,
    );
    return () => clearTimeout(t);
  }, [question]);

  // Warm the model up in the background so the first question is quicker.
  // It starts once the chat has been drawn and the first touches handled (the load runs natively,
  // but reading the model file competes with the first frame for the phone's memory and storage);
  // anything sent first is queued and answered when it is ready, and never waits on this start.
  useEffect(() => {
    let started = false;
    const warm = () => {
      if (started) return;
      started = true;
      ensureLlm(setStatus)
        .then(() => setStatus(''))
        .catch((e) => setStatus(t("The AI didn't load. {reason}", { reason: friendlyMessage(e) })))
        .finally(() => {
          busyRef.current = false;
          setPhase('idle');
          // Sent while the model was loading.
          pumpRef.current();
        });
    };
    const cancel = whenIdle(warm, 1500);
    return cancel;
  }, []);

  // A question is about to be asked (typed, held mic, or waiting to be sent): the side prompts
  // not yet read in wait, so it isn't held up behind the sorter's (~30 s on a Pixel 5, which
  // can't be cut short) and is sorted with a short prompt instead (llm.ts holdSideReads).
  const aboutToAsk = question.trim() !== '' || holding || queue.length > 0;
  useEffect(() => {
    if (!aboutToAsk) return;
    holdSideReads();
    return releaseSideReads;
  }, [aboutToAsk]);

  // "Stop listening" / "start listening" said to Sidekick.
  useEffect(() => onListeningByVoice(setListening), []);
  // Asked in the chat: "clear the chat" (its card's New chat button), and a request that waited
  // for a setting to be switched on, asked again once it is (pending-request.ts).
  const newChatRef = useRef<() => void>(() => {});
  useEffect(() => onNewChatRequest(() => newChatRef.current()), []);
  useEffect(() => pendingRequests.onRun((q) => askRef.current(q)), []);
  // Listening can stop outside this screen (Stop in the notification, Android ending the service):
  // re-read the real state when the app comes back and every few seconds while it is open, so the
  // button never shows "on" for a microphone that is off. A cheap synchronous native read.
  useEffect(() => {
    const sync = () => {
      // Being switched on: the button already shows it; the native state follows.
      if (listenStartingRef.current) return;
      const on = isListening();
      setListening((was) => {
        // Stopped elsewhere: drop the "Listening for …" line too.
        if (was && !on) setStatus((st) => (st === listenStatus() ? '' : st));
        return on;
      });
    };
    const sub = AppState.addEventListener('change', (st) => st === 'active' && sync());
    const timer = setInterval(() => AppState.currentState !== 'background' && sync(), 3000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  // Listening stays on across the app being killed and reopened.
  useEffect(() => {
    resumeListening()
      .then((on) => on && setListening(true))
      .catch(() => {});
  }, []);

  // Plugged-in cameras, mics and headphones; the headset button asks a question (walk mode).
  useEffect(() => {
    openBestCamera();
    const stopWatch = watchDevices(() => setHandsFreeMode(handsFreeOn()));
    const stopButton = listenMediaButton((action) => {
      if (action !== 'ask') return;
      noteHeadsetAsk();
      setHandsFreeMode(handsFreeOn());
      if (holdingRef.current) return void holdEndRef.current();
      setAsking(true);
      holdStartRef.current(true);
    });
    const stopTicks = hapticsForDrafts();
    // New messages read aloud (Settings > Connections > Read incoming messages).
    const stopIncoming = watchIncoming((text) => {
      if (busyRef.current) return;
      const at = Date.now();
      setMessages((m) => [...m, { id: `in${at}`, role: 'assistant', text, at }]);
      new StreamingSpeaker(true).finish(text);
    });
    // A ringing call in hands-free mode: who is calling is said, then answer or decline by
    // voice (Settings → Assistant → Answer calls by voice; call-voice.ts).
    const stopCalls = watchCalls(() => busyRef.current || holdingRef.current);
    // The car connects / disconnects, or walk mode times out.
    const poll = setInterval(() => setHandsFreeMode(handsFreeOn()), 30_000);
    return () => {
      stopWatch();
      stopButton();
      stopTicks();
      stopIncoming();
      stopCalls();
      clearInterval(poll);
    };
  }, []);

  // Routines while the chat is open: shown and spoken like an answer (Settings › Routines).
  useEffect(() => {
    setRoutineUi(async (run) => {
      const label = t('Routine: {name}', { name: routineLabel(run.routine) });
      if (run.quick == null && !busyRef.current) {
        routineRef.current = { label: run.late ? `${label} ${run.late}` : label };
        await routineAskRef.current(run.question);
        return null;
      }
      const text =
        run.quick ?? (await answerQuestion(run.question, null, () => {}, { routine: true })).text;
      const shown = run.late ? `${text} ${run.late}` : text;
      const at = Date.now();
      setMessages((m) => [
        ...m,
        { id: `ru${at}`, role: 'user', text: label, at },
        { id: `ra${at}`, role: 'assistant', text: shown, at },
      ]);
      const speak = shouldSpeak({
        spoken: false,
        headphones: headphonesOn(),
        enabled: getSettings().speakAnswers,
      });
      if (speak && !busyRef.current) new StreamingSpeaker(true).finish(text);
      // Shown only: with Listen on, the next line is heard as a reply to it (reply-window.ts).
      else if (
        opensReplyWindow({
          android: Platform.OS === 'android',
          spoken: false,
          voiced: false,
          listening: isListening(),
        })
      )
        SidekickNative.listenForReply?.();
      return shown;
    });
    return () => setRoutineUi(null);
  }, []);

  useEffect(() => {
    const stopWatch = watchLiveCamera();
    const stopLive = onLiveCamera(setLive);
    return () => {
      stopWatch();
      stopLive();
    };
  }, []);

  // The chat continues from where it was left.
  useEffect(() => {
    // After a few hours away the chat opens clean: no history is read for the first frame (the
    // time of the last exchange is in the saved chat state, one key read); "Earlier
    // conversation" loads it. Otherwise the last exchanges are drawn as before.
    const fresh = openingView(lastTurnAt(loadChatState().turns), Date.now()) === 'fresh';
    if (fresh) {
      setFreshFrom(Date.now());
      setHistoryReady(true);
      startTimes.mark('chat history shown');
    }
    // The latest exchanges first, so the chat is drawn at once; the rest of the page once idle.
    (fresh ? Promise.resolve([]) : loadChatHistory(FIRST_HISTORY_EXCHANGES))
      .then((h) => {
        if (!fresh) olderRef.current.more = h.length > 0;
        // The saved state can miss the last exchange: the newest message on disk decides too.
        const newest = h.length ? Math.max(...h.map((m) => m.at)) : undefined;
        if (!fresh && openingViewOf(undefined, newest, Date.now()) === 'fresh') {
          setFreshFrom(Date.now());
        }
        setMessages((now) => [...h, ...now]);
        // Messages a restored backup brought back unsent, each with its card.
        void heldMessages(h)
          .then((held) => {
            if (held.length) setMessages((now) => [...now, ...held]);
          })
          .catch((e) => console.log(`[chat] held messages not shown: ${errorLabel(e)}`));
        if (h.length >= FIRST_HISTORY_EXCHANGES * 2)
          whenIdle(() => setTimeout(() => loadOlderRef.current(), 600));
      })
      .catch((e) => console.log(`[chat] history failed: ${errorLabel(e)}`))
      .finally(() => {
        setHistoryReady(true);
        startTimes.mark('chat history shown');
        // Android, once: "Make Sidekick your phone's assistant" (the only thing offered after
        // install; other permissions are asked when first needed).
        offerAssistant(Platform.OS, SidekickNative);
        // The first open after setup: a short hello (words only, no suggestion chips).
        const intro = takeIntroMessage();
        if (!intro) return;
        notices.post({ key: INTRO_NOTICE, kind: 'info', text: intro.text });
      });
  }, []);

  // Wake word / background listening events, and moving what was heard into memory.
  useEffect(() => {
    configureListening();
    // Only the owner's voice (or the wake word) may interrupt an answer.
    void syncOwnerVoice().catch(() => {});
    // Consent mode: no voiceprint is kept for people who never agreed (older builds kept one).
    void forgetUnagreedVoices().catch(() => {});
    startFollowupNotifications();
    const subs = [
      SidekickNative.addListener('onWake', () => {
        // The pictures a question is about are the ones from now, not from when it is answered.
        markAsk();
        setStatus(t('Listening…'));
      }),
      // The words so far, live while the user talks; the final text replaces them.
      // An entry's microphone: its levels for the first moment, to tell silenced audio (zeros).
      // Its voice, too: the listening does not give up while someone is speaking (voiceLevel).
      SidekickNative.addListener('onMicLevel', (e: { level: number }) => {
        const watch = entryMicRef.current;
        if (!entryListenRef.current || !pttOnRef.current) return;
        if (!watch.checked) watch.levels.push(e.level);
        watch.floor = Math.min(watch.floor ?? e.level, e.level);
        if (voiceLevel(e.level, watch.floor))
          heardRef.current = { ...heardRef.current, lastVoiceAt: Date.now() };
      }),
      SidekickNative.addListener('onPartialTranscript', (e) => {
        // The captions screen is hearing (its own words, or the iPhone's push-to-talk path).
        if (e.source === 'captions' || captionsOn()) return;
        if (e.source === 'ptt') startTimes.mark('first words heard');
        if (e.source === 'ptt' && entryListenRef.current)
          heardRef.current = entryHeardNext(heardRef.current, e.text, Date.now());
        else if (e.source === 'ptt' && e.text !== heardRef.current.text)
          heardRef.current = {
            ...heardRef.current,
            firstWordAt: heardRef.current.firstWordAt ?? Date.now(),
            lastWordAt: Date.now(),
            text: e.text,
          };
        // Dictating: the words so far go straight into the field (the final text replaces them).
        const d = dictationRef.current;
        if (d && e.source === 'ptt') {
          dictationRef.current = { ...d, heard: e.text };
          setQuestion(dictationText(d, e.text));
          return;
        }
        if (!busyRef.current || e.source === 'question') setStatus(partialStatus(e.text));
        // A spoken question is on its way: the model is free for it when it comes.
        if (e.source === 'question' && !busyRef.current) {
          if (e.text) holdBackground();
          else if (!awaitingVoiceRef.current) releaseBackground();
        }
        // Still talking after a barge-in: keep waiting for the question.
        if (bargeWaitRef.current) armBargeWait(bargeWaitRef.current.replyId);
      }),
      SidekickNative.addListener('onQuestion', (e) => {
        console.log(
          `[ask] spoken question received${busyRef.current ? ': waits for the answer under way' : ''}`,
        );
        clearBargeWait();
        // Voice chat: every line is said to Sidekick (no name, nothing to sort out as overheard);
        // one that comes while it answers waits its turn, never dropped.
        if (voiceChatRef.current) {
          voiceActiveAtRef.current = Date.now();
          voiceHeardAtRef.current = Date.now();
          askRef.current(e.text, true);
          return;
        }
        askRef.current(e.text, e.followUp, heardLine(e, getSettings().wakePhrase));
      }),
      // Talking over the answer stops it (natively): what is said next is asked first.
      SidekickNative.addListener('onBargeIn', () => {
        setStatus(t('Listening…'));
        console.log(`[ask] barge-in${busyRef.current ? ' while answering' : ''}`);
        const over = readingRef.current;
        readingRef.current = null;
        cutReading(over, true);
        armBargeWait(over?.id ?? lastReplyRef.current);
        if (busyRef.current) {
          bargedRef.current = true;
          stopRef.current('now');
        }
      }),
      SidekickNative.addListener('onVoiceIdle', (e) => {
        // The answer before was stopped for the one now being said: not the end of anything.
        if (e?.stopped && interruptedRef.current) {
          interruptedRef.current = false;
          return;
        }
        // An answer waits behind the one just read out: it is read now. Every answer is, unless
        // the voice was stopped, which drops the waiting one.
        if (speaker.current?.held) {
          if (!e?.stopped) {
            console.log('[voice] the next answer is read out');
            readingRef.current = heldRef.current;
            heldRef.current = null;
            setSpeakingId(lastReplyRef.current);
            speaker.current.release();
            setTimeout(() => pumpRef.current(), 0);
            return;
          }
          dropHeld(true);
        }
        // The lines that waited go on; after a talk-over, once what was said over it is answered.
        setTimeout(() => pumpRef.current(), e?.stopped ? BARGE_EVENT_MS : 0);
        // Stopped by talking over it: onBargeIn comes next and marks the answer cut off.
        if (!e?.stopped) readingRef.current = null;
        // Voice chat: Sidekick has finished speaking, it is the user's turn (a subtle cue).
        if (voiceChatRef.current) listenCue('turn');
        conversation.current.answered(Date.now());
        setSpeakingId(null);
        // The voice ended because the person stopped it (the speaker button, Stop, a new
        // question): that is not the end of an answer, so nothing opens the microphone for a
        // reply (not the read-back's listening, not the voice chat's next turn).
        if (userStoppedVoiceRef.current) {
          userStoppedVoiceRef.current = false;
          readBackRef.current = null;
          if (awaitingVoiceRef.current) {
            awaitingVoiceRef.current = false;
            releaseBackground();
          }
          return;
        }
        if (awaitingVoiceRef.current) {
          awaitingVoiceRef.current = false;
          releaseBackground();
        }
        // A correction that came while the answer was still being spoken (late-correction.ts).
        const owedLine = lateRef.current.take(t('About the answer before:'));
        if (owedLine) sayLateRef.current(owedLine);
        // Read back: the countdown starts now, and the mic listens for "yes / no / change it"
        // (with Listen on, its follow-up window hears the answer instead).
        const rb = readBackRef.current;
        readBackRef.current = null;
        if (rb) {
          readBackDone(rb);
          if (!isListening()) setTimeout(() => holdStartRef.current(true, READ_BACK_REPLY_MS), 150);
        }
      }),
      // The cause is in the phone's log; the native side sends a fixed plain line.
      SidekickNative.addListener('onListenError', () =>
        setStatus(t('Listening paused. Tap to resume.')),
      ),
      { remove: clearBargeWait },
    ];
    /** Whether the tick moved anything (heard lines, imports, vectors). */
    // Photos and notes are read only in a quiet spell: one in hand can't be stopped (quiet-time.ts).
    const notQuiet = () => busyRef.current || !quietNow();
    const tick = async (): Promise<boolean> => {
      if (busyRef.current) return true;
      let moved = 0;
      try {
        moved += await ingestJournal();
        // Enabled data sources (notifications, folders, calendar, contacts) when due.
        moved += await syncSourcesIfDue();
        // New memories get vectors in batches, sooner while charging.
        moved += await embedWhenIdle(notQuiet);
        // Idle: read one saved photo's text into memory (only if the model is already loaded).
        // Else, charging and idle: caption one stored camera frame (a question or opening the app
        // stops it).
        void describeOnePhoto(busyRef.current).then((did) =>
          did || busyRef.current ? false : captionOneFrame(busyRef.current),
        );
        // Uses the model only if it is already loaded; a question cancels it.
        if (!busyRef.current) await inferFactsIfIdle();
        if (!busyRef.current) await inferFollowupsIfIdle();
        if (!busyRef.current) await inferNamesIfIdle();
        if (!busyRef.current) await translateHeardIfIdle();
        if (!busyRef.current) await updateConversationNotes();
        // Phone search (only what the user allowed): a few photos read on the charger.
        if (!notQuiet()) await indexPhotosWhenIdle(notQuiet);
        void driveBackupIfDue();
      } catch (e) {
        console.log(`[memory] ingest failed: ${errorLabel(e)}`);
      }
      return moved > 0;
    };
    // Every 30 s while there is work, backing off to 2 min while idle (chat-logic.ts).
    let wait = MEMORY_TICK_MS;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let ended = false;
    const loop = async () => {
      const did = await tick().catch(() => false);
      if (ended) return;
      wait = nextMemoryTickMs(wait, did);
      timer = setTimeout(() => void loop(), wait);
    };
    // Opening the app pauses frame captions for a while, so the phone is quick when picked up.
    const appState = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      noteUserActive();
      noteQuestion();
    });
    // The listeners are in: what the mic heard since the app's screen opened (a wake word and
    // question said during start-up) is handed over now, in order.
    SidekickNative.listenJsReady?.();
    void loop();
    return () => {
      ended = true;
      subs.forEach((s) => s.remove());
      appState.remove();
      if (timer) clearTimeout(timer);
    };
  }, [armBargeWait, clearBargeWait, cutReading, dropHeld, setQuestion]);

  // The widget's Capture opens the camera for that one photo.
  const captureEntry = entry?.kind === 'capture';
  const cameraOn = (useCamera || captureEntry) && permission?.granted === true;
  const busy = phase !== 'idle';
  useOnScreen('modal:camera', cameraOn && 'Full-screen camera open: shutter, flip and close');

  const toggleCamera = async () => {
    if (useCamera) {
      setUseCamera(false);
      setCameraReady(false);
      return;
    }
    if (!permission?.granted && !(await requestPermission()).granted) {
      setStatus(t('Camera permission is needed.'));
      return;
    }
    // The recorder holds the camera while Live runs: one app can't hold it twice.
    if (live) stopLiveCamera();
    setUseCamera(true);
  };

  // The open preview lends a picture to "what does it see?" while Live is off (camera-preview.ts).
  const previewOpen = cameraOn && cameraReady && !live;
  useEffect(() => {
    if (!previewOpen) return;
    setPreviewGrab(async () => {
      const pic = await camera.current?.takePictureAsync({ quality: 0.8, shutterSound: false });
      return stripFile(pic?.uri);
    });
    return () => setPreviewGrab(null);
  }, [previewOpen]);

  const toggleLive = async () => {
    if (live) {
      stopLiveCamera();
      return;
    }
    if (!permission?.granted && !(await requestPermission()).granted) {
      setStatus(t('Camera permission is needed.'));
      return;
    }
    // The preview hands the camera to the recorder: one app can't hold it twice.
    setUseCamera(false);
    setCameraReady(false);
    if (!startLiveCamera()) setStatus(t("Couldn't start the live camera."));
    else if (takeModeIntro('live')) setModeHint(MODE_INTRO.live());
  };

  /** Turning Context off while a recording is being saved asks first; anything else just goes. */
  const askBeforeContextOff = (turningOff: boolean, go: () => void) => {
    if (!turningOff || !contextOffLoses({ recordingSaving: recordingIdRef.current !== null })) {
      go();
      return;
    }
    showDialog(
      t('A recording is still being saved'),
      t('Turning Context off now can cut it short. Turn it off anyway?'),
      [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Turn off'), style: 'destructive', onPress: go },
      ],
    );
  };

  // Long press on the Context button: everything off (remembered), or the last combination back.
  const quickContext = async () => {
    const hearingOk = Platform.OS !== 'ios';
    const plan = quickContextPlan(
      { hearing: listening, seeing: live },
      readLastContext(SidekickNative),
      hearingOk,
    );
    if (plan.remember) saveLastContext(SidekickNative, plan.remember);
    if (hearingOk && plan.next.hearing !== listening) await toggleListening();
    if (plan.next.seeing !== live) await toggleLive();
  };

  // Switched off while its start still waits (the permission prompt is up): the start undoes
  // itself, so the microphone never stays on behind a button that shows it off.
  const listenTurn = useRef(latestOnly()).current;
  const toggleListening = async () => {
    if (listening) {
      listenTurn.cancel();
      listenStartingRef.current = false;
      stopListening();
      setListening(false);
      setListenIntro(false);
      setStatus('');
      return;
    }
    // The button turns on at once; the permission prompts and the microphone follow. A message
    // sent meanwhile is asked like any other (nothing here waits on the chat).
    listenStartingRef.current = true;
    const latest = listenTurn.begin();
    setListening(true);
    const err = await startListening()
      .catch((e) => t("Couldn't start listening. {reason}", { reason: friendlyMessage(e) }))
      .finally(() => latest() && (listenStartingRef.current = false));
    if (!latest()) {
      if (!err) {
        stopListening();
        console.log('[listen] switched off while it started; stopped again');
      }
      return;
    }
    if (err) {
      setListening(false);
      setStatus(err);
      return;
    }
    setStatus(listenStatus());
    // The first time: what Listen does, how to ask with it on, and where its notes go.
    if (takeListenIntro()) setListenIntro(true);
  };

  // Also while answering: what is said then waits its turn like a typed message.
  // `dictate`: the composer's mic; the words go into the field instead of being asked.
  // The button shows listening the moment it is pressed (the line above the field, the red mic);
  // the microphone starts right behind it. Only the first press of a session waits, for the
  // permission prompts: asking again on every press took several round trips before the button
  // changed.
  const holdStart = async (
    free = false,
    maxMs = HANDS_FREE_MAX_MS,
    dictate = false,
    trigger?: DictationTrigger,
  ) => {
    if (handsFree.current || holdingRef.current) return;
    // Dictation opens only from a person's own action (the composer's mic).
    if (dictate && !trigger) {
      console.log('[listen] dictation start refused: no user action');
      return;
    }
    if (dictate && trigger === 'mic-activate')
      console.log('[listen] dictation start: trigger=mic-activate');
    else if (dictate) console.log('[listen] dictation start: trigger=mic-press');
    clearBargeWait();
    entryListenRef.current = trigger === 'assist-entry';
    dictationRef.current = dictate ? startDictation(questionRef.current) : null;
    const seq = ++holdSeqRef.current;
    heardRef.current = {
      startedAt: Date.now(),
      firstWordAt: null,
      lastWordAt: null,
      text: '',
      // An entry's listening: not ready until speech-to-text says it is in memory.
      ...(trigger === 'assist-entry' ? { readyAt: null } : {}),
    };
    setHolding(true);
    const hint = dictate
      ? free
        ? MIC_HINT.send
        : MIC_HINT.release
      : free
        ? MIC_HINT.tap
        : MIC_HINT.hold;
    setMic({ since: Date.now(), hint, dictate });
    setStatus('');
    if (free) handsFree.current = setTimeout(() => holdEndRef.current(), maxMs);
    if (!micAllowedRef.current) {
      const allowed = await askMicPermission().catch(() => false);
      if (!allowed) {
        if (holdSeqRef.current === seq) {
          if (handsFree.current) clearTimeout(handsFree.current);
          handsFree.current = null;
          dictationRef.current = null;
          setHolding(false);
          setAsking(false);
        }
        setStatus(t('Microphone permission is needed.'));
        return;
      }
      micAllowedRef.current = true;
      // Ended (or pressed again) while the permission was being asked: nothing to start.
      if (holdSeqRef.current !== seq || !holdingRef.current) return;
    }
    // The mic opens first (nothing said after the tap is lost); the rest follows.
    SidekickNative.pttStart();
    pttOnRef.current = true;
    entryMicRef.current = {
      since: Date.now(),
      levels: [],
      checked: trigger !== 'assist-entry',
    };
    haptic('listen');
    listenCue('start');
    // A reading in parts pauses (it can go on, or be told "next" by voice), not ends.
    pauseReading();
    dropHeld();
    speaker.current?.stop();
    setSpeakingId(null);
    markAsk();
  };

  // `end`: how a dictation ends (chat-logic.ts DictationEnd); hands-free asks what was heard.
  const holdEnd = async (end: DictationEnd = 'keep') => {
    // An entry's listening that is sent asks only the real utterance, not the stray words before it.
    const entryLead =
      entryListenRef.current && end === 'release' ? (heardRef.current.leadWords ?? 0) : 0;
    entryListenRef.current = false;
    setAsking(false);
    if (handsFree.current) clearTimeout(handsFree.current);
    handsFree.current = null;
    if (!holdingRef.current) {
      dictationRef.current = null;
      return;
    }
    holdSeqRef.current++;
    setHolding(false);
    if (!pttOnRef.current) {
      // Ended before the microphone had started (the permission prompt was still up).
      dictationRef.current = null;
      return;
    }
    pttOnRef.current = false;
    listenCue('stop');
    setStatus(t('Transcribing…'));
    // Sending a dictation waits for the final words, but not for ever: past the cap, what was
    // heard so far (the live words keep coming meanwhile) is sent.
    const sending = !!dictationRef.current && end !== 'keep';
    if (sending) dictationSendingRef.current = true;
    try {
      const stopped = SidekickNative.pttStop();
      const { text, voice } = (sending
        ? await withinMs(stopped, DICTATION_FINAL_WAIT_MS)
        : await stopped) ?? { text: '', voice: null };
      if (voice && !offRecordRef.current) void learnOwnerVoice(voice).catch(() => {});
      // Dictation: the final words replace the live ones in the field.
      const d = dictationRef.current;
      if (d) {
        dictationRef.current = null;
        const heard = dropLeadWords(text.trim() || d.heard.trim(), entryLead);
        if (heard) setQuestion(dictationText(d, heard));
        // The Send arrow sends the field (typed words too); letting go of a held mic sends only
        // when something was heard (a press with nothing said sends nothing).
        const hasSomething =
          !!questionRef.current.trim() || !!photoRef.current || filePendingRef.current;
        const send = end === 'send' ? hasSomething : end === 'release' && !!heard;
        setStatus(heard || send ? '' : t("I didn't catch that."));
        if (!send) return;
        dictationSendingRef.current = false;
        // Said, not typed: the answer is spoken back like any voice question.
        voiceSendRef.current = !!heard;
        await ask();
        return;
      }
      if (voiceDiscardRef.current) {
        voiceDiscardRef.current = false;
        setStatus('');
        return;
      }
      // The final words, else the live ones seen meanwhile; the notice only when nothing at all was
      // recognised, and never in voice chat (silence there is not a turn).
      const out = turnOutcome({
        finalText: text,
        partialText: heardRef.current.text,
        voiceChat: voiceChatRef.current,
      });
      if (!out.ask) {
        setStatus(out.notice === 'miss' ? t("I didn't catch that.") : '');
        voiceMissRef.current++;
        return;
      }
      voiceMissRef.current = 0;
      setStatus('');
      await ask(out.ask);
    } catch (e) {
      // Dictation: what was heard so far stays in the field.
      dictationRef.current = null;
      setStatus(t("Couldn't hear you. {reason}", { reason: friendlyMessage(e) }));
    } finally {
      dictationSendingRef.current = false;
    }
  };

  // Voice chat (the button at the bottom right): tap to start; it listens until you pause, asks
  // (the same ask() path as the mic, answered aloud), and listens again once the answer has been
  // said. Stop ends it. Not the ear (Listen): that one listens to the room for the wake word
  // all day; this one is a conversation with Sidekick, only while it is open on screen.
  const [voiceChat, setVoiceChat] = useState(false);
  /** Voice chat's mute: the mic hears silence while Sidekick keeps talking (Android). */
  const [voiceMuted, setVoiceMuted] = useState(false);
  const voiceChatRef = useRef(false);
  const voiceMissRef = useRef(0);
  const voiceDiscardRef = useRef(false);
  /**
   * Android: the native mic stays open with echo cancellation and hears every line (also over
   * the voice, and while the answer is thought of); a turn ends on the speech pause. Elsewhere
   * (or an older native module) each turn is a push-to-talk the app starts and ends itself.
   */
  const voiceNative = () => Platform.OS === 'android' && !!SidekickNative.voiceChatStart;
  /** When voice chat last heard or said something: a forgotten chat ends (voice-chat-logic.ts). */
  const voiceActiveAtRef = useRef(0);
  /** When voice chat's last line was handed to the app, for the turn's timing line. */
  const voiceHeardAtRef = useRef(0);
  const stopVoiceChat = () => {
    if (!voiceChatRef.current) return;
    voiceChatRef.current = false;
    setVoiceChat(false);
    setVoiceMuted(false);
    voiceMissRef.current = 0;
    if (voiceNative()) SidekickNative.voiceChatStop?.();
    listenCue('stop');
    if (holdingRef.current && pttOnRef.current) {
      voiceDiscardRef.current = true;
      void holdEnd();
    }
    if (phase === 'thinking' || phase === 'answering') stop();
    dropHeld();
    speaker.current?.stop();
    setSpeakingId(null);
    setStatus('');
  };
  const toggleVoiceChat = () => {
    if (voiceChatRef.current) {
      // Leaving mid-answer stops that answer: ask first.
      if (
        leavingVoiceChatLoses({
          phase: phase === 'thinking' || phase === 'answering' ? phase : 'idle',
          speaking: speakingId !== null,
        })
      )
        return showDialog(t('Leave voice chat?'), t('The answer being given will stop.'), [
          { text: t('Cancel'), style: 'cancel' },
          { text: t('Leave'), style: 'destructive', onPress: stopVoiceChat },
        ]);
      return stopVoiceChat();
    }
    void startVoiceChat();
  };
  const startVoiceChat = async () => {
    if (voiceChatRef.current || holdingRef.current || dictationSendingRef.current) return;
    // The answers are spoken: Speak answers is turned on for it (the speaker button turns it off).
    if (!getSettings().speakAnswers) updateSettings({ speakAnswers: true });
    voiceChatQuietRef.current = false;
    if (!micAllowedRef.current) {
      const allowed = await askMicPermission().catch(() => false);
      if (!allowed) return void setStatus(t('Microphone permission is needed.'));
      micAllowedRef.current = true;
    }
    if (voiceChatRef.current) return;
    voiceChatRef.current = true;
    voiceMissRef.current = 0;
    voiceActiveAtRef.current = Date.now();
    clearBargeWait();
    setVoiceChat(true);
    if (voiceNative()) {
      // The mic opens first (what is said right after the tap is kept); the models load meanwhile.
      SidekickNative.voiceChatStart?.();
      listenCue('start');
      void ensureLlm().catch(() => {});
    }
  };
  // Native voice chat: a forgotten chat ends once nothing was heard or said for a while.
  useEffect(() => {
    if (!voiceChat || !voiceNative()) return;
    const poll = setInterval(() => {
      if (busyRef.current || speakingIdRef.current !== null) voiceActiveAtRef.current = Date.now();
      else if (voiceChatIdle(voiceActiveAtRef.current, Date.now())) {
        voiceChatRef.current = false;
        setVoiceChat(false);
        SidekickNative.voiceChatStop?.();
        setStatus(t('Voice chat ended: I heard nothing.'));
      }
    }, 5000);
    return () => clearInterval(poll);
  }, [voiceChat]);
  // Push-to-talk voice chat (iPhone): each turn once nothing is being answered or said, listen (a
  // pause ends the turn). Two turns in a row with nothing said end the chat.
  useEffect(() => {
    if (!voiceChat || voiceNative() || holding || phase !== 'idle' || speakingId !== null) return;
    if (voiceChatQuietRef.current) return;
    if (voiceMissRef.current >= 2) {
      voiceChatRef.current = false;
      voiceMissRef.current = 0;
      setVoiceChat(false);
      setStatus(t('Voice chat ended: I heard nothing.'));
      return;
    }
    const timer = setTimeout(() => {
      if (!voiceChatRef.current || holdingRef.current) return;
      void holdStart(true, MIC_TAP_MAX_MS, false).then(() =>
        setMic((m) => ({ ...m, hint: MIC_HINT.voiceChat })),
      );
    }, 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- holdStart is recreated each render
  }, [voiceChat, holding, phase, speakingId]);
  // The screen goes away or another page opens over it: the chat ends with it.
  useEffect(
    () => () => {
      if (voiceChatRef.current) SidekickNative.voiceChatStop?.();
      voiceChatRef.current = false;
    },
    [],
  );

  // Mic: tap to dictate, then tap the Send arrow it turned into (stops and sends) or Stop
  // dictating (the words stay to edit); or hold to talk and let go to send, sliding away first to
  // keep the words instead. The words stream into the field. Hands-free (driving / walking) asks
  // what was heard.
  const micIn = (at: Point) => {
    if (dictationSendingRef.current) return;
    voiceChatQuietRef.current = false;
    if (holdingRef.current || handsFree.current) {
      micPress.current = { start: Date.now(), at, end: true };
      return;
    }
    micPress.current = { start: Date.now(), at };
    void holdStart(false, HANDS_FREE_MAX_MS, !handsFreeMode, 'mic-press');
  };
  const micOut = (at: Point) => {
    const p = micPress.current;
    micPress.current = null;
    if (!p) return;
    const dictating = !!dictationRef.current;
    if (p.end) {
      // The Send arrow: let go away from it, and nothing happens (it keeps listening).
      if (dictating && slidOff(p.at, at)) return;
      return void holdEnd(dictating ? 'send' : 'keep');
    }
    // The microphone was refused meanwhile: nothing is listening, so nothing to keep open.
    if (!holdingRef.current) return;
    if (isMicTap(p.start)) {
      // Tapped: it listens until Send, Stop dictating or the mic is tapped again. Nothing ends it
      // on a pause; only a long safety limit does (a mic left on by mistake).
      const maxMs = dictating ? DICTATION_MAX_MS : MIC_TAP_MAX_MS;
      handsFree.current = setTimeout(() => holdEndRef.current(), maxMs);
      setMic((m) => ({ ...m, hint: dictating ? MIC_HINT.send : MIC_HINT.tap }));
    } else void holdEnd(dictating ? (slidOff(p.at, at) ? 'keep' : 'release') : 'keep');
  };
  // A screen reader's double tap on the mic: it starts as a tap would, and ends as Send would.
  const micActivate = () => {
    if (dictationSendingRef.current) return;
    if (holdingRef.current || handsFree.current)
      return void holdEnd(dictationRef.current ? 'send' : 'keep');
    void holdStart(
      true,
      handsFreeMode ? MIC_TAP_MAX_MS : DICTATION_MAX_MS,
      !handsFreeMode,
      'mic-activate',
    );
  };

  // Typing while dictating: the edit is kept and later words go after it.
  const editQuestion = (t: string) => {
    const d = dictationRef.current;
    if (d) dictationRef.current = editedDuringDictation(d, t);
    setQuestion(t);
    // Typing ends an entry's tentative listening: what was heard stays in the field, unsent.
    if (entryListenRef.current) stopEntryListening();
  };

  /** The person took over the field: stop the entry's listening, keep what it heard. */
  const stopEntryListening = () => {
    if (!entryListenRef.current) return;
    console.log('[listen] entry listening end: field touched');
    entryListenRef.current = false;
    void holdEndRef.current('keep');
  };

  const notSaved = () => {
    if (!offRecordRef.current) return false;
    setStatus(t('Off the record: nothing is saved. Leave it to save photos.'));
    return true;
  };

  // "Also save photos I take to the phone's gallery" (Settings › Camera & audio): a copy of a
  // photo taken here goes to the gallery too; a line says so only when it could not.
  const toGallery = (path: string) =>
    void alsoSaveTakenPhoto(path, offRecordRef.current).then((line) => line && setStatus(line));

  // Shutter tap: the photo waits in the composer (nothing is looked at until Send) and the
  // camera closes. Hold: saved to memory instead, with a voice note while held (released = saved).
  // With the video button on, a tap films a short clip instead (a second tap ends it), and the
  // clip waits in the composer as a file. The self-timer counts down first. Also how a photo or
  // clip asked for by voice is taken (ask-camera.ts takeShot).
  const takeShot = async (ask?: ShotAsk) => {
    if (filming) return void camera.current?.stopClip();
    if (!cameraOn || captureRef.current || shootingRef.current) return;
    shootingRef.current = true;
    const setup = askCameraState().setup;
    const kind = ask?.kind ?? setup.shot;
    try {
      const wait = Math.min(MAX_TIMER_S, Math.max(0, ask?.timer ?? setup.timer));
      const t0 = Date.now();
      for (let left = wait; left > 0; left = countdown(wait, Date.now() - t0)) {
        setShotCount(left);
        await new Promise((r) => setTimeout(r, 200));
      }
      setShotCount(null);
      if (kind === 'video') {
        // Sound needs the microphone; without it the clip is filmed silent.
        const sound = await askMicPermission().catch(() => false);
        if (!sound) setClipMute(true);
        if (setup.shot !== 'video') setAskShot('video');
        // The preview takes a moment to change to filming.
        if (!sound || setup.shot !== 'video')
          await new Promise((r) => setTimeout(r, MODE_SETTLE_MS));
        setFilming(true);
        const clip = stripFile(
          (await camera.current?.recordClip(clipSeconds(ask?.seconds))) ?? undefined,
        );
        if (!clip) throw new Error('no video');
        openShared({
          filePath: clip,
          mime: 'video/mp4',
          fileName: clipName(new Date()),
          at: Date.now(),
        });
      } else {
        if (setup.shot !== 'photo') {
          setAskShot('photo');
          await new Promise((r) => setTimeout(r, MODE_SETTLE_MS));
        }
        // Full detail: a closer look is cut from this file (closer-look.ts).
        const pic = await camera.current?.takePictureAsync({ quality: 0.9, shutterSound: false });
        const path = stripFile(pic?.uri);
        if (!path) throw new Error('no photo');
        haptic('tap');
        // The shutter shows the shot first; a photo asked for by voice goes straight to the message.
        if (!ask) {
          setReviewing(path);
          return;
        }
        attachPhoto({ path, at: Date.now(), from: 'camera' });
        toGallery(path);
      }
      setUseCamera(false);
      setCameraReady(false);
    } catch (e) {
      setStatus(
        kind === 'video'
          ? t("Couldn't take the video. {reason}", { reason: friendlyMessage(e) })
          : t("Couldn't take the photo. {reason}", { reason: friendlyMessage(e) }),
      );
    } finally {
      setShotCount(null);
      setFilming(false);
      shootingRef.current = false;
    }
  };
  const takeShotRef = useRef(takeShot);
  useEffect(() => {
    takeShotRef.current = takeShot;
  });
  // The volume keys are the shutter while the camera is open (not while a photo waits
  // for Use photo or Retake, nor in live mode); anywhere else they change the volume.
  const volumeShutterOn = cameraOn && !live && !reviewing;
  useEffect(() => {
    if (!volumeShutterOn) return;
    return listenVolumeShutter(() => void takeShotRef.current());
  }, [volumeShutterOn]);
  // A photo or clip asked for by voice or typing: the camera opens if it is closed, then shoots.
  const cameraReadyRef = useRef(false);
  useEffect(() => {
    cameraReadyRef.current = cameraOn && cameraReady && !live;
  });
  useEffect(() => {
    setShooter((ask) => {
      void (async () => {
        if (!cameraReadyRef.current) {
          if (!permission?.granted && !(await requestPermission()).granted) {
            setStatus(t('Camera permission is needed.'));
            return;
          }
          setUseCamera(true);
          for (let i = 0; i < 50 && !cameraReadyRef.current; i++)
            await new Promise((r) => setTimeout(r, 100));
          if (!cameraReadyRef.current) return;
          // The lens, zoom and light asked for just before settle in first.
          await new Promise((r) => setTimeout(r, 400));
        }
        await takeShotRef.current(ask);
      })();
    });
    return () => setShooter(null);
  }, [permission?.granted, requestPermission]);

  const captureStart = () => {
    if (!cameraOn || captureRef.current || notSaved()) return;
    const at = Date.now();
    const photo = (async () => {
      const pic = await camera.current?.takePictureAsync({ quality: 0.8, shutterSound: false });
      return stripFile(pic?.uri);
    })();
    // Set synchronously so a quick tap's release always finds it.
    const mic = (async () => {
      if (holdingRef.current || !(await askMicPermission())) return false;
      SidekickNative.pttStart();
      return true;
    })();
    captureRef.current = { photo, at, mic };
    setCapturing(true);
    setStatus(t('Captured · keep holding to add a voice note'));
  };

  const captureEnd = async () => {
    const c = captureRef.current;
    if (!c) return;
    captureRef.current = null;
    setCapturing(false);
    try {
      let note: string | null = null;
      if (await c.mic) {
        const { text, voice } = await SidekickNative.pttStop();
        // A quick tap records a fraction of a second of nothing: only keep real notes.
        if (Date.now() - c.at > 800 && text) note = text;
        if (note && voice) void learnOwnerVoice(voice).catch(() => {});
      }
      const path = await c.photo;
      if (!path) throw new Error('no photo');
      await capturePhoto(path, note, c.at);
      toGallery(path);
      setStatus(note ? t('Saved photo with note: “{note}”', { note }) : t('Saved photo'));
    } catch (e) {
      setStatus(t("Couldn't save. {reason}", { reason: friendlyMessage(e) }));
    }
  };

  const closeAttachment = useCallback(() => {
    const a = attachmentRef.current;
    if (a?.recordingId && !a.text && !a.error && (a.progress ?? 0) < 1)
      cancelRecording(a.recordingId);
    a?.frames?.forEach((f) => SidekickNative.deleteFile(f.path));
    // The kept copy of a PDF, text or sheet (what "send this" would attach).
    if (a?.keptPath) SidekickNative.deleteFile(a.keptPath);
    a?.screenFrames?.forEach((f) => SidekickNative.deleteFile(f.path));
    a?.pictureFrames?.forEach((f) => SidekickNative.deleteFile(f.path));
    // A long PDF's copy, kept until all of it was read.
    if (a?.kind === 'pdf' && a.path && a.path !== a.keptPath) SidekickNative.deleteFile(a.path);
    // Selected text: the other app gets nothing back, and its waiting step closes.
    if (a?.kind === 'selection' && a.replaceable) integrationsNative()?.finishProcessText?.(null);
    attachmentRef.current = null;
    setAttachment(null);
    setFilePending(false);
  }, [setFilePending]);

  /** Removed with its ×, or replaced: a shutter photo nobody sent is deleted. */
  const dropPhoto = useCallback(() => {
    const p = photoRef.current;
    if (p?.from === 'camera') SidekickNative.deleteFile(p.path);
    setPhoto(null);
  }, [setPhoto]);

  // Several photos and files can wait: what waits already (a photo, or a file not sent yet)
  // moves over, and the new one takes its place. False when the message is full.
  const carryWaiting = useCallback((): boolean => {
    const pending = filePendingRef.current ? attachmentRef.current : null;
    const now = waitingNow(photoRef.current, pending);
    if (!now) return true;
    if (!roomForMore(moreRef.current)) {
      setStatus(t('A message can carry up to {n} photos and files.', { n: MAX_INPUTS }));
      return false;
    }
    setMore([...moreRef.current, now]);
    if (photoRef.current) setPhoto(null);
    else {
      attachmentRef.current = null;
      setAttachment(null);
      setFilePending(false);
    }
    return true;
  }, [setFilePending, setMore, setPhoto]);

  /** Everything else waiting is dropped (a new chat, or its ×): unsent shutter photos go. */
  const dropMore = useCallback(
    (key?: string) => {
      for (const w of moreRef.current) {
        if (key && w.key !== key) continue;
        if (w.camera && w.input.kind === 'photo') SidekickNative.deleteFile(w.input.path);
        if (w.input.kind === 'file') {
          const a = w.input.attachment;
          if (a.recordingId && !a.text && !a.error) cancelRecording(a.recordingId);
          a.frames?.forEach((f) => SidekickNative.deleteFile(f.path));
          if (a.kind === 'pdf' && a.path) SidekickNative.deleteFile(a.path);
        }
      }
      setMore(key ? moreRef.current.filter((w) => w.key !== key) : []);
    },
    [setMore],
  );

  const attachPhoto = useCallback(
    (p: ComposerPhoto) => {
      if (photoRef.current?.path !== p.path && !carryWaiting()) {
        if (p.from === 'camera') SidekickNative.deleteFile(p.path);
        return;
      }
      setPhoto(p);
    },
    [carryWaiting, setPhoto],
  );

  // Shared into Sidekick from another app, or attached with the paperclip: a picture or a file,
  // recording, video, link or selected text waits in the composer until Send (a file then stays
  // as the chat's attachment, shared-doc.ts); text goes into the field.
  // A second share while a file is still opening: the later one wins, whichever opens first.
  const shareTurn = useRef(latestOnly()).current;
  /** When a single photo was last sent: a photo-only attachment from before it is not the subject. */
  const photoSentAtRef = useRef(0);
  const openShared = useCallback(
    (item: SharedItem) => {
      const kind = sharedKind(item);
      setKeepable(keepableShare(item));
      const latest = shareTurn.begin();
      if (kind === 'image' || kind === 'text') {
        if (item.imagePath) attachPhoto({ path: item.imagePath, at: Date.now(), from: 'picked' });
        const text = sharedComposerText(item);
        if (text) setQuestion((cur) => (cur.trim() ? `${cur.trim()}\n${text}` : text));
        return;
      }
      if (!kind) return;
      // A Sidekick backup is restored on its own page, not asked about.
      if (kind === 'file' && isSharedBackup(item)) {
        router.push({
          pathname: '/settings/backup',
          params: { file: item.filePath, name: item.fileName ?? '' },
        });
        return;
      }
      setStatus(t('Opening the file…'));
      void attachmentFor(item)
        .then((a) => {
          if (!a) return;
          if (!latest()) {
            console.log('[share] an earlier share opened after a later one; the later one is kept');
            return;
          }
          if (a.kind === 'image' && a.path) {
            // A picture sent as a file: asked about like a photo (sight + text in it).
            attachPhoto({ path: a.path, at: Date.now(), from: 'picked' });
            return;
          }
          setScreen(null);
          // A photo or an unsent file waiting: this one joins it. A file already sent (the
          // chat's attachment) is replaced, as before.
          if (photoRef.current || filePendingRef.current) {
            if (!carryWaiting()) return;
          } else if (attachmentRef.current && attachmentRef.current.at !== a.at) closeAttachment();
          attachmentRef.current = a;
          setAttachment(a);
          setFilePending(true);
          // A page from the in-app browser comes with the question to ask about it, and is
          // answered at once: the same path as Send, with the page attached.
          if (item.question) {
            setQuestion(item.question);
            if (item.page) sendTypedRef.current();
          }
        })
        .catch((e) => console.log(`[share] ${errorLabel(e)}`))
        .finally(() => latest() && setStatus(''));
    },
    [attachPhoto, carryWaiting, closeAttachment, setFilePending, setQuestion, shareTurn],
  );
  useEffect(() => watchShares(openShared), [openShared]);
  // A page read in the in-app browser (the "Ask Sidekick about this page" button): attached with
  // its question, waiting for Send like a shared link.
  useEffect(
    () =>
      watchPageHandoff((p) =>
        openShared({
          page: { url: p.url, title: p.title, text: p.text },
          question: p.question,
          at: Date.now(),
        }),
      ),
    [openShared],
  );
  const attachFile = () => {
    void pickAttachment()
      .then((item) => item && openShared(item))
      .catch((e) => {
        console.log(`[attach] ${errorLabel(e)}`);
        setStatus(t("Couldn't open the file picker."));
      });
  };

  // A recording being read: progress, then who said what (saved to memory) and a line in the chat.
  const recordingDone = useCallback((line: string, at = Date.now()) => {
    setMessages((m) => [...m, { id: `r${at}`, role: 'assistant', text: line, at }]);
  }, []);
  const recordingId: string | null =
    attachment?.recordingId &&
    !attachment.text &&
    !attachment.error &&
    (attachment.progress ?? 0) < 1
      ? attachment.recordingId
      : null;
  const recordingIdRef = useRef<string | null>(null);
  recordingIdRef.current = recordingId;
  useEffect(() => {
    if (!recordingId) return;
    let finishing = false;
    const check = () => {
      const st = recordingStatus(recordingId);
      if (!st) return;
      if ((st.finished || st.error) && !finishing) {
        finishing = true;
        void finishRecording(recordingId, offRecordRef.current).then((r) => {
          if (!r) return;
          setAttachment((a) =>
            a?.recordingId === recordingId
              ? r.text
                ? { ...a, text: r.text, progress: 1 }
                : // A video with no speech still has its pictures.
                  a.kind === 'video' && a.frames?.length
                  ? { ...a, progress: 1 }
                  : { ...a, error: r.line }
              : a,
          );
          recordingDone(r.line);
        });
        return;
      }
      const progress = st.totalMs ? Math.min(0.99, st.doneMs / st.totalMs) : 0;
      setAttachment((a) => (a?.recordingId === recordingId ? { ...a, progress } : a));
    };
    check();
    const off = watchRecordings(check);
    const timer = setInterval(check, 5000);
    return () => {
      off();
      clearInterval(timer);
    };
  }, [recordingId, recordingDone]);
  // Recordings left reading when the app was closed carry on; finished ones are saved.
  useEffect(() => {
    void resumeRecordings(offRecordRef.current).then((done) => {
      for (const r of done) recordingDone(r.line);
    });
  }, [recordingDone]);

  const replaceInApp = (text: string) => {
    const ok = integrationsNative()?.finishProcessText?.(text) ?? false;
    setStatus(ok ? '' : t('That app is no longer waiting for the text. Copy it instead.'));
    if (ok) setAttachment(null);
  };

  // Stop, or Send now ('now'): the answer ends cleanly with what it wrote (marked stopped); its
  // remaining steps (routing, tools, the lookup's second pass) get nothing (llm.ts stopAnswer).
  const stop = (why: 'stop' | 'now' = 'stop') => {
    if (busyRef.current) {
      stopReasonRef.current = why;
      stopAnswer();
    } else cancelLlm();
    stopResearch();
    stopPicture();
    dropHeld();
    speaker.current?.stop();
    setSpeakingId(null);
    awaitingVoiceRef.current = false;
    releaseBackground();
  };

  /** Queues a message sent while answering; `first` (Send now) stops the answer for it. */
  const queueMessage = (m: QueuedMessage, first: boolean) => {
    setQueue((qq) => (first ? toFront(enqueue(qq, m), m.id) : enqueue(qq, m)));
    if (first) stop('now');
  };

  const ask = async (
    spoken?: string,
    followUp = false,
    offRecordNow = offRecordRef.current,
    /**
     * Try again: this text, replacing the last exchange (the composer is left as it is); with
     * the label and place it was first shown and asked with.
     */
    again?: {
      text: string;
      replace: Exchange;
      label?: string;
      where?: string;
      setting?: string;
      photo?: ComposerPhoto | null;
      /** "Look it up online" under an answer that couldn't say: asked again with a web search. */
      lookup?: boolean;
    },
    /** A message sent while busy, now answered in turn. */
    from?: QueuedMessage,
    /** Heard with Sidekick's name (the wake word): the whole line and whose voice. */
    heardNow?: Heard,
  ) => {
    const typed = spoken === undefined && !again && !from;
    // A typed question is about the camera now (the moment Send was pressed), not about a wake
    // word heard a while ago and not about what the camera sees once the sorter has run.
    if (typed) markTypedAsk();
    if (!from) startTimes.mark('first message sent');
    // Something was asked after a barge-in: no "didn't catch that" for it.
    clearBargeWait();
    userStoppedVoiceRef.current = false;
    voiceChatQuietRef.current = false;
    // The first-run hello (three things to try) goes once anything is sent; it is posted once.
    notices.dismiss(INTRO_NOTICE);
    const voiceSend = voiceSendRef.current;
    voiceSendRef.current = false;
    const voiced = from ? from.spoken : spoken !== undefined || (typed && voiceSend);
    if (from) [followUp, offRecordNow] = [from.followUp, from.offRecord];
    const heard = from ? from.heard : heardNow;
    // Editing a queued message: the new text takes its place in the queue.
    const eq = editingQueuedRef.current;
    if (typed && eq) {
      setEditingQueued(null);
      if (queueRef.current.some((m) => m.id === eq)) {
        setQueue((qq) => editQueued(qq, eq, questionRef.current));
        setQuestion('');
        pumpRef.current();
        return;
      }
    }
    // What waits in the composer goes with this message (not with a Try again, a queued one or a
    // routine's question): the photo, or the file not sent yet. Try again keeps its own photo.
    const fromComposer = !again && !from && !routineRef.current;
    const onePhoto = from
      ? (from.photo ?? null)
      : again
        ? (again.photo ?? null)
        : fromComposer
          ? photoRef.current
          : null;
    // Several things waiting: they go together, read as one (many-inputs.ts), not as a photo.
    const manyNow: ChatInput[] | null = from
      ? (from.inputs ?? null)
      : fromComposer
        ? inputsToSend(
            moreRef.current,
            photoRef.current,
            filePendingRef.current ? attachmentRef.current : null,
          )
        : null;
    const photoNow = manyNow ? null : onePhoto;
    const fileNow: SentFile | null = manyNow
      ? sentSet(manyNow)
      : from
        ? (from.file ?? null)
        : fromComposer && filePendingRef.current && attachmentRef.current
          ? sentFile(attachmentRef.current)
          : null;
    const takeComposer = () => {
      if (!fromComposer) return;
      if (manyNow) {
        // Sent: the files are the message's now (nothing is deleted with the chips).
        setMore([]);
        setPhoto(null);
        attachmentRef.current = null;
        setAttachment(null);
        setFilePending(false);
        return;
      }
      if (photoNow) setPhoto(null);
      if (fileNow) setFilePending(false);
    };
    // Sent while answering: queued, answered in turn. A line heard while one answer is read out
    // and the next waits behind it is queued too: one answer waits at a time.
    if (busyRef.current || (!typed && !again && voiced && speaker.current?.held)) {
      const text =
        (typed ? questionRef.current : (spoken ?? '')).trim() || (fileNow ? 'Summarise this.' : '');
      // A queued message whose turn came while something else had just started: it goes back to
      // the front of the queue (never dropped).
      if (from) return setQueue((qq) => toFront(enqueue(qq, from), from.id));
      if ((!text && !photoNow) || again)
        return void console.log('[ask] send ignored: nothing to send');
      // A card waiting for a tap is what keeps the chat busy: writing again leaves it untapped,
      // so nothing is done and the new message is answered now, not after the card expires.
      if (lapseApproval()) console.log('[ask] wrote again with a card waiting: the card lapsed');
      if (typed) {
        setQuestion('');
        if (editingRef.current) setEditing(null);
      }
      takeComposer();
      const barged = !typed && bargedRef.current;
      bargedRef.current = false;
      const at = Date.now();
      queueMessage(
        {
          id: `q${at}`,
          text,
          at,
          spoken: !typed || voiceSend,
          followUp,
          offRecord: offRecordNow,
          ...(heard ? { heard } : {}),
          ...(photoNow ? { photo: photoNow } : {}),
          ...(fileNow ? { file: fileNow } : {}),
          ...(manyNow ? { inputs: manyNow } : {}),
        },
        barged,
      );
      return;
    }
    // A screenshot from the assist key is for questions asked soon after, not ones much later.
    // A photo sent with this message is what it is about (a file attached earlier waits).
    if (photoNow) photoSentAtRef.current = Date.now();
    const onFile = attachmentRef.current;
    // Photos only, and a newer photo sent: the follow-ups are about the newer one (its chip goes).
    const older = !photoNow && !manyNow && supersededByPhoto(onFile, photoSentAtRef.current);
    if (older) closeAttachment();
    const att = photoNow || manyNow || older ? null : onFile;
    const grab =
      !att && !photoNow && screen && Date.now() - screen.at < SCREEN_MAX_AGE_MS ? screen : null;
    if (screen && !grab && !photoNow) setScreen(null);
    // The words as sent: nothing typed with a photo or file shows just the photo or file.
    const said = (from?.text ?? again?.text ?? spoken ?? questionRef.current).trim();
    const q =
      said ||
      questionForEmpty(
        photoNow,
        att,
        { camera: DEFAULT_PHOTO_QUESTION, picked: SHARED_QUESTION, file: 'Summarise this.' },
        !!manyNow,
      ) ||
      (grab ? (grab.shared ? SHARED_QUESTION : SCREEN_QUESTION) : '');
    if (!q) return void console.log('[ask] send ignored: nothing to send');
    // Edit (the typed question sent from the box) or Try again: replaces the last exchange, if
    // it still is the last one. Anything else asked meanwhile ends the edit.
    const target = again?.replace ?? (typed ? editingRef.current : null);
    const replace =
      target &&
      (!offRecordNow || target.reply.failed) &&
      lastExchange(messagesRef.current)?.reply.id === target.reply.id
        ? target
        : null;
    if (editingRef.current) setEditing(null);
    if (typed) setQuestion('');
    takeComposer();
    // Asking brings the chat to its end, to follow the answer.
    followRef.current = true;
    setShowJump(false);
    busyRef.current = true;
    bargedRef.current = false;
    stopReasonRef.current = null;
    // When this line was heard (voice chat), for its timing line: it may have waited its turn.
    const heardAtMs = from ? from.at : voiceHeardAtRef.current;
    // The answer before it is still being read out: a queued or spoken question lets it finish and
    // its own answer is read next. It used to stop the voice, so with lines queued only the last
    // answer was heard (phone, 27 Dec). A question typed now still stops it.
    const behind =
      Platform.OS === 'android' &&
      !typed &&
      !again &&
      (voiced || !!from) &&
      awaitingVoiceRef.current &&
      !speaker.current?.silenced
        ? speaker.current
        : null;
    // One given up on may still be ending: it stays stopped, and is waited for below.
    if (!windingRef.current) answerOver();
    // This is the question a Shortcut is waiting on: its answer is handed back when it ends.
    const replyTo = intentReplyRef.current?.q === q ? intentReplyRef.current : null;
    if (replyTo) intentReplyRef.current = null;
    // Questions a Send now stopped before their answer began: answered together with this one.
    const owed = owedRef.current;
    owedRef.current = [];
    const modelQ = withOwed(owed, q);
    let written = '';
    let answerFailed = false;
    holdBackground();
    awaitingVoiceRef.current = false;
    const keepHistory = conversation.current.keepHistory(followUp, Date.now());
    // A failed background pass must not leave the chat busy for ever (every later message would
    // wait in the queue with no answer).
    // Nor one that never ends: the question goes on after STOP_WAIT_MS whatever it does.
    const at = Date.now();
    const userId = `u${at}`;
    const replyId = `a${at}`;
    lastReplyRef.current = replyId;
    // Try again keeps the earlier answers as versions of the new one (‹ 1/2 ›); Edit doesn't.
    let kept: ReturnType<typeof keptVersions> = [];
    if (replace) {
      await versionWorkRef.current.catch(() => {});
      // The version shown now is the one stored (a flip may have just finished).
      const reply = messagesRef.current.find((m) => m.id === replace.reply.id) ?? replace.reply;
      if (again) kept = keptVersions(reply);
      // Out of the model's chat, the saved chat and memory before it is asked again (a failed
      // answer saved nothing, so its bubbles just go).
      if (!reply.failed)
        await forgetLastExchange(reply.text, reply.momentId).catch((e) =>
          console.log(`[chat] forgetting the last exchange failed: ${errorLabel(e)}`),
        );
      setMessages((m) => withoutExchange(m, replace));
    }
    const routine = routineRef.current;
    routineRef.current = null;
    // "Ask about this": shown by the setting's name, asked with its id and where it was asked.
    const label = from?.label ?? again?.label;
    const where = from?.where ?? again?.where;
    const setting = from?.setting ?? again?.setting;
    setMessages((m) => [
      ...m,
      {
        id: userId,
        role: 'user',
        text: routine?.label ?? label ?? (photoNow || fileNow ? said : q),
        ...(label && !routine ? { asked: q } : {}),
        ...(where ? { where } : {}),
        ...(setting ? { setting } : {}),
        at,
        spoken: voiced,
        offRecord: offRecordNow,
        ...(photoNow ? { media: [{ momentAt: at, kind: 'photo', path: photoNow.path }] } : {}),
        // A screenshot asked about stays with its question, as a photo does.
        ...(grab?.shot ? { media: [{ momentAt: at, kind: 'photo', path: grab.shot }] } : {}),
        ...(manyNow?.some((i) => i.kind === 'photo')
          ? {
              media: manyNow.flatMap((i) =>
                i.kind === 'photo' ? [{ momentAt: at, kind: 'photo' as const, path: i.path }] : [],
              ),
            }
          : {}),
        ...(fileNow ? { file: fileNow } : {}),
      },
      {
        id: replyId,
        role: 'assistant',
        text: '',
        at,
        pending: true,
        offRecord: offRecordNow,
        ...(kept.length ? { versions: [...kept, { text: '' }], version: kept.length } : {}),
      },
    ]);
    setPhase('thinking');
    // A question while a screen is read in parts pauses it where it was (reading-now.ts).
    pauseReading();
    const hf = handsFreeOn();
    const speak = shouldSpeak({
      spoken: voiced || hf,
      headphones: headphonesOn(),
      enabled: getSettings().speakAnswers || hf,
    });
    const waits = speak && behind;
    if (!waits) {
      dropHeld();
      speaker.current?.stop();
    }
    const sp = waits ? new StreamingSpeaker(speak, behind) : new StreamingSpeaker(speak);
    speaker.current = sp;
    if (!waits) setSpeakingId(speak ? replyId : null);
    // Asked aloud and not answered aloud: why, for the log (vc21: a card's reply was not spoken
    // and nothing said so).
    if (voiced && !speak) {
      const why = notSpokenWhy(getSettings().speakAnswers || hf);
      console.log(`[ask] asked aloud, not answered aloud: ${why}`);
    }
    // Kept for the next open until the answer begins (see inflightRef). Not for Off the record, a
    // routine, a file or a Try again.
    if (!offRecordNow && !routine && !fileNow && !again)
      setInflight(
        from ?? {
          id: `q${at}`,
          text: q,
          at,
          spoken: voiced,
          followUp,
          offRecord: false,
          ...(heard ? { heard } : {}),
          ...(photoNow ? { photo: photoNow } : {}),
          ...(manyNow ? { inputs: manyNow } : {}),
          ...(label ? { label } : {}),
          ...(where ? { where } : {}),
          ...(setting ? { setting } : {}),
        },
      );
    setProgress('');
    // A photo description still running ends first (the model must be free). After the question
    // is drawn, so a send is never invisible while this waits.
    if (!(await endsWithin(yieldToQuestion(), STOP_WAIT_MS)))
      console.log(`[ask] a photo description is still ending; asking anyway`);
    let tick: ReturnType<typeof setInterval> | undefined;
    // A request that holds several things gets a bubble for each part (assistant.ts answerParts):
    // the one being written, and what the parts before it said (for the voice).
    let bubbleId = replyId;
    let saidBefore = '';
    const partId = (i: number) => (i ? `${replyId}p${i}` : replyId);
    let inParts = false;
    // A card this spoken request left waiting for a yes or no ("Delete 2 reminders…?"): its
    // question is what is said, and the reply goes to it (continue-request.ts cardSince).
    const cardNow = () => (voiced && !inParts ? cardSince(at) : null);
    try {
      // Only a photo attached in the composer (or a screenshot) is looked at: none is taken here.
      const imagePath: string | null = photoNow?.path ?? grab?.shot ?? null;
      let answered = false;
      let webOffered = false;
      let correctedText: string | undefined;
      /** The lookup's words the check's offer came with (Online on, a lookup ran). */
      let webOfferQuery: string | undefined;
      /** The search window was opened by itself for this question (once per question). */
      let windowOpened = false;
      let shownFinal = false;
      // A slow step counts its seconds; nothing new for STALL_MS and the chat stops waiting
      // (answer-watch.ts).
      const watch = new AnswerWatch(Date.now());
      let gaveUp = false;
      const showStep = (line: string) => {
        if (answered || gaveUp) return;
        watch.step(line, Date.now());
        setProgress(progressLine(line, 0));
      };
      showStep(imagePath ? 'Looking…' : THINKING);
      let giveUp: (r: 'stalled') => void = () => {};
      const stalled = new Promise<'stalled'>((res) => (giveUp = res));
      tick = setInterval(() => {
        const now = Date.now();
        const reading = readingPromptIn(now);
        // Background reads stay behind this question however long the one it waits for takes.
        if (reading) holdBackground();
        if (watch.stalled(now, approvalWaiting(), lastSignOfLife(now))) giveUp('stalled');
        else if (!answered && !gaveUp) {
          // A bare "Thinking…" while a prompt is read in: it says what it waits for.
          if (reading && watch.status === THINKING) watch.step(GETTING_READY, now);
          setProgress(watch.line(now));
        }
      }, 1000);
      // The answer before this one was given up on and has not ended yet: until it has, letting
      // the model answer again would let that one go on too.
      if (windingRef.current) {
        await windingRef.current;
        // Unless Stop was pressed on this one meanwhile.
        if (!stopReasonRef.current) answerOver();
      }
      // The background passes are stopped so the question has the model at once. Under the
      // watch, and never waited on for long: a pass that never ended held the question on
      // "Thinking…" for minutes, before it was even sorted (phone, vc17).
      const passesEnded = await endsWithin(
        Promise.all([
          stopFactInference(),
          stopFollowupInference(),
          stopNameInference(),
          stopConversationNotes(),
          stopTranslateHeard(),
        ]),
        STOP_WAIT_MS,
      );
      if (!passesEnded) console.log(`[ask] background passes still ending; asking anyway`);
      // What was said aloud is put right aloud too; for a Shortcut waiting, in its answer.
      const correctAloud = (line: string) => {
        lateRef.current.add(line, {
          of: replyId,
          heard: speak,
          // While an answer is read out, or waits to be (it would take that one's place), it is said
          // at the voice's end.
          busy: busyRef.current || !!readingRef.current || !!speaker.current?.held,
          say: sayLateRef.current,
          // A look through the pictures may end after the next question was answered.
          before: messagesRef.current
            .slice(messagesRef.current.findIndex((m) => m.id === replyId) + 1)
            .some((m) => m.role === 'assistant' && !m.id.startsWith(replyId))
            ? t('About the answer before:')
            : undefined,
        });
        // Still waiting there: not read yet.
        if (replyTo && SidekickNative.kvGet(answerKey(replyTo.token)) != null)
          SidekickNative.kvSet(
            answerKey(replyTo.token),
            `${line}\n\n${written}`.slice(0, MAX_ANSWER_CHARS),
          );
      };
      // What a bubble shows is kept with its saved exchange (shown-keep.ts), so it is there after
      // the screen is made again or the app was closed. What comes before the answer is saved
      // waits for it.
      const savedAt = new Map<string, number>();
      const early = new Map<string, Partial<ChatMessage>>();
      const keep = (id: string, patch: Partial<ChatMessage>, asked: string) => {
        const at = savedAt.get(id);
        if (at == null) early.set(id, { ...early.get(id), ...patch });
        else keepShown(at, patch, asked);
      };
      const keepResult = (id: string, x: Answer, patch: Partial<ChatMessage>, asked: string) => {
        const at = x.momentId ?? x.savedId;
        if (at == null) return;
        savedAt.set(id, at);
        keep(id, { ...early.get(id), ...patch }, asked);
      };
      // offTheRecord: uses all memories, saves nothing (assistant.ts).
      const opts = {
        keepHistory,
        offTheRecord: offRecordNow,
        spoken: voiced,
        // Progress as it happens, until the first words of the answer replace it.
        onStatus: showStep,
        onFound: (media: ChatMedia[]) => {
          setMessages((m) =>
            patchMessage(m, replyId, { media: withoutPosted(media, postedPhotos(m)) }),
          );
          // Before the answer is there, its own media take their place (resultPatch).
          if (shownFinal)
            keep(replyId, { media: withoutPosted(media, postedPhotos(messagesRef.current)) }, q);
        },
        // The note from memory the answer was drawn from: a source line under it.
        onSource: (source: AnswerSource, note: GivenNote) => {
          setMessages((m) => patchMessage(m, replyId, { source }));
          void noteRef(note).then((sourceRef) => {
            if (!sourceRef) return;
            setMessages((m) => patchMessage(m, replyId, { sourceRef }));
            keep(replyId, { sourceRef }, q);
          });
        },
        ...(again?.lookup ? { forceLookup: true } : {}),
        routine: !!routine,
        voiceAnswer: speak,
        where,
        setting,
        heard,
        // The answer couldn't give the facts. Online off: the browser link, under it. Online on:
        // the search window opens by itself on the question (docs/decisions/0018), the link
        // stays to open it again.
        onWebOffer: (o?: { query?: string }) => {
          webOffered = true;
          webOfferQuery = o?.query;
          if (shownFinal && !imagePath && !grab) {
            const patch = webOfferPatch(q);
            recordOffers(patch);
            setMessages((m) => patchMessage(m, replyId, patch));
            keep(replyId, patch, q);
          }
        },
        // The answer said something was done and no tool did it: the correction goes under it.
        onCorrected: (text: string, line: string) => {
          correctedText = text;
          if (shownFinal) setMessages((m) => patchMessage(m, replyId, { text }));
          correctAloud(line);
        },
        onPartCorrected: (i: number, text: string, line: string) => {
          setMessages((m) => patchMessage(m, partId(i), { text }));
          correctAloud(line);
        },
        onPart: (i: number, of: number, question: string) => {
          inParts = true;
          const id = partId(i);
          bubbleId = id;
          const part = { index: i, of, question };
          answered = false;
          showStep(THINKING);
          setPhase('thinking');
          setMessages((m) =>
            i
              ? [
                  ...m,
                  {
                    id,
                    role: 'assistant',
                    text: '',
                    at: Date.now(),
                    pending: true,
                    offRecord: offRecordNow,
                    part,
                  },
                ]
              : patchMessage(m, id, { part }),
          );
        },
        onPartDone: (i: number, o: PartOutcome<Answer>) => {
          if (!o.result) return;
          const done = o.result;
          if (done.text) saidBefore += `${done.text}\n`;
          const patch = resultPatch(done, o.question);
          recordOffers(patch);
          const stopped = o.state === 'stopped' || undefined;
          setMessages((m) => patchMessage(m, partId(i), { ...patch, stopped }));
          keepResult(partId(i), done, { ...patch, stopped }, o.question);
        },
        onPartWebOffer: (i: number, question: string) => {
          recordOffers({ webAsk: { question } });
          setMessages((m) => patchMessage(m, partId(i), { webAsk: { question } }));
          keep(partId(i), { webAsk: { question } }, question);
        },
      } as Parameters<typeof answerQuestion>[3];
      /** Whether the search window may open by itself now (browser-logic.ts mayOpenSearchWindow). */
      const mayOpen = () =>
        mayOpenSearchWindow({
          foreground: AppState.currentState !== 'background',
          routine: !!routine,
          attachment: !!imagePath || !!grab,
          gaveUp,
          stopped: !!stopReasonRef.current,
          openedAlready: windowOpened,
        });
      const openWindow = (query: string, asked: string) => {
        windowOpened = true;
        console.log('[web] search window opened by itself');
        void openSearchWindow(query, asked).catch(() => {});
      };
      /** The check said the answer needed the web: what the bubble gets, and the window opened. */
      const webOfferPatch = (asked: string): Partial<ChatMessage> => {
        const move = webOfferMove({
          online: getSettings().webLookup,
          mayOpen: mayOpen(),
          query: webOfferQuery,
        });
        if (move === 'open') openWindow(webOfferQuery ?? '', asked);
        return move === 'lookup'
          ? { lookupOffer: true }
          : { webAsk: { question: asked, ...(webOfferQuery ? { query: webOfferQuery } : {}) } };
      };
      // What a finished answer puts in its bubble. A search the person asked for, or one the open
      // sources found nothing for, opens the in-app browser on it at once (they drive it; the
      // link under the reply opens it again).
      const resultPatch = (x: Answer, asked: string): Partial<ChatMessage> => {
        if (x.browserQuery && x.openBrowser && mayOpen()) openWindow(x.browserQuery, asked);
        return answerPatch(x, asked);
      };
      const answerPatch = (x: Answer, asked: string): Partial<ChatMessage> => {
        // The check already answered (before the bubble was final): its offer goes in now.
        const offer = webOffered && asked === q && !imagePath && !grab ? webOfferPatch(q) : null;
        return {
          text: asked === q && correctedText ? correctedText : x.text,
          pending: false,
          web: x.web ?? [],
          webAsk: x.browserQuery
            ? { question: asked, query: x.browserQuery }
            : offer?.webAsk
              ? x.webQuery && !offer.webAsk.query
                ? { ...offer.webAsk, query: x.webQuery }
                : offer.webAsk
              : x.webLink && !imagePath && !grab
                ? { question: asked, query: x.webQuery }
                : { question: '' },
          lookupOffer: offer?.lookupOffer || undefined,
          media: mediaForAnswer(x as Answer & { media?: ChatMedia[] }, [
            ...postedPhotos(messagesRef.current),
            ...(photoNow ? [{ path: photoNow.path, at: Date.now() }] : []),
          ]),
          draftId: x.draftId,
          textResult: att?.kind === 'selection' || undefined,
          momentId: x.momentId,
          picture: x.picture,
          link: x.link,
          links: x.links,
          card: x.card,
          task: x.task ? { id: x.task.id } : undefined,
        };
      };
      holdLiveCamera(true);
      // The screen asked about, for the screen_text tool (its exact words, on demand).
      setScreenNow(grab && !grab.shared ? grab : null);
      const onAnswerText = (full: string) => {
        if (gaveUp) return;
        watch.alive(Date.now());
        if (!answered) setProgress('');
        answered = true;
        setInflight(null);
        written = saidBefore + full;
        setPhase('answering');
        const id = bubbleId;
        setMessages((m) => patchMessage(m, id, { text: full }));
        sp.update(cardNow()?.text ?? written);
      };
      const aboutFile = (a: Attachment): Promise<Awaited<ReturnType<typeof answerQuestion>>> => {
        // When its first words were shown, for the log (a sheet's worked-out answer comes whole).
        const t0 = Date.now();
        let firstMs = 0;
        const shown = (full: string) => {
          if (!firstMs && full) firstMs = Date.now() - t0;
          onAnswerText(full);
        };
        return answerShared(a, modelQ, shown, showStep, offRecordNow).then((x) => {
          // A web page read once is kept for the next question about it; so are a video's
          // pictures once looked at, and a column added to a sheet.
          const page = x.page && a.kind === 'page' ? { text: x.page.text, name: x.page.title } : {};
          // A shared link that led to a file (a spreadsheet, a recording): that file, read, takes
          // the link's place.
          const linked = x.attach;
          if (linked) setAttachment((c) => (c?.at === a.at ? { ...linked, at: a.at } : c));
          else if (x.page || x.update)
            setAttachment((c) => (c?.at === a.at ? { ...c, ...page, ...x.update } : c));
          // A chart drawn from a sheet's numbers shows with the answer.
          const media = x.chart
            ? [{ momentAt: 0, kind: 'photo' as const, path: x.chart }]
            : undefined;
          return { ...x, media, usedPhoto: null, sources: [], ttftMs: firstMs, local: true };
        });
      };
      // A file asked for about the attachment ("turn this into a spreadsheet"; save_as): its
      // content comes from the attached file, then the file is made (attached-file.ts).
      const fileFrom = async (
        a: Attachment,
        ask: FileAsk,
      ): Promise<Awaited<ReturnType<typeof answerQuestion>>> => {
        const t0 = Date.now();
        const made = await fileFromAttachment(a, modelQ, ask, showStep, offRecordNow);
        // What was read for it (a long PDF's other pages) is kept for the next question.
        if (made.update) setAttachment((c) => (c?.at === a.at ? { ...c, ...made.update } : c));
        const plan = made.plan;
        const text = plan.kind === 'reply' ? plan.text : '';
        onAnswerText(text);
        return {
          text,
          usedPhoto: null,
          sources: [],
          ms: Date.now() - t0,
          ttftMs: 0,
          local: true,
          savedId: made.savedId,
          links: plan.kind === 'reply' ? plan.links : undefined,
          media:
            plan.kind === 'reply' && plan.picture
              ? [{ momentAt: 0, kind: 'photo' as const, path: plan.picture }]
              : undefined,
        };
      };
      // Receipts in the attached photos as rows of a sheet (receipts.ts): a card first.
      const receiptsFrom = async (
        a: Attachment,
        sheet: string,
      ): Promise<Awaited<ReturnType<typeof answerQuestion>>> => {
        const t0 = Date.now();
        const photos = a.photos?.length ? a.photos : a.kind === 'image' && a.path ? [a.path] : [];
        const { receiptsToRows } = await import('@/engine/receipts');
        const plan = await receiptsToRows(photos, sheet, showStep, offRecordNow);
        const text = plan.kind === 'reply' ? plan.text : '';
        onAnswerText(text);
        return { text, usedPhoto: null, sources: [], ms: Date.now() - t0, ttftMs: 0, local: true };
      };
      // With a file attached the model still sorts the request first: "turn off spoken answers"
      // changes the setting instead of being answered about the file.
      // The request is sorted first; only when it is about what was sent is that read. Several
      // things are read into one attachment then (each photo looked at once), kept for the
      // next questions.
      const about = (get: () => Promise<Attachment | null>) =>
        answerQuestion(modelQ, null, onAnswerText, {
          ...opts,
          attached: true,
          // Sent with this very message: what it is about, whatever the sorter makes of the words.
          attachedNow: !!manyNow || !!fileNow,
          // A question answered from memory still has the file's best matching parts with it.
          fileMatches: att ? (q: string) => fileMatchesPart(att, q) : undefined,
          // What a question is read against to see whether it is about the file at all.
          fileGist: att ? (q: string) => fileGist(att, q) : undefined,
          // What "send this" attaches: the kept file, or the picture itself (share.ts).
          attachedFile: att?.keptPath
            ? { path: att.keptPath, name: att.name }
            : att?.kind === 'image' && att.path
              ? { path: att.path, name: att.name }
              : undefined,
        }).then(async (r) => {
          if (!r.makeFile && !r.notTool && !r.receipt) return r;
          const a = await get();
          if (!a) {
            // Stopped only when the person stopped it; a file that could not be read says so.
            const said = stopReasonRef.current
              ? t('Stopped.')
              : t('I couldn’t read that to answer. Try sending it again.');
            onAnswerText(said);
            return { ...r, text: said, notTool: undefined, makeFile: undefined };
          }
          return r.receipt
            ? receiptsFrom(a, r.receipt.sheet)
            : r.makeFile
              ? fileFrom(a, r.makeFile)
              : aboutFile(a);
        });
      const answering: Promise<Awaited<ReturnType<typeof answerQuestion>>> = manyNow
        ? about(async () => {
            const set = await readInputs(manyNow, modelQ, showStep);
            if (set) {
              attachmentRef.current = set;
              setAttachment(set);
              setFilePending(false);
            }
            return set;
          })
        : att?.error
          ? // A file that could not be read: said plainly, whatever the request was sorted as (it was
            // sorted to "make a PDF" and answered with a stale line; emulator h2h F11).
            Promise.resolve().then(() => {
              const text = t('{error} Close it with the ✕ to ask about something else.', {
                error: att.error ?? '',
              });
              onAnswerText(text);
              return {
                text,
                usedPhoto: null,
                sources: [],
                ms: 0,
                ttftMs: 0,
                local: true,
              } as Awaited<ReturnType<typeof answerQuestion>>;
            })
          : att
            ? about(async () => att)
            : answerQuestion(
                grab ? screenQuestion(modelQ, grab) : modelQ,
                imagePath,
                onAnswerText,
                opts,
              );
      const first = await Promise.race([answering, stalled]);
      watch.finish();
      if (first === 'stalled') {
        // Nothing happened for minutes: stop it and say so, instead of a line that never ends.
        // Stopped as by the Stop button: its later steps get nothing, so nothing is looked up or
        // done after the line that says so. It stays stopped until it has ended (windingRef).
        gaveUp = true;
        stopAnswer();
        const winding = woundDown(answering, () => lastSignOfLife(Date.now())).then((ended) => {
          if (!ended) console.log('[ask] the answer given up on has not ended');
          if (windingRef.current !== winding) return;
          windingRef.current = null;
          if (!busyRef.current) answerOver();
        });
        windingRef.current = winding;
        stopResearch();
        stopPicture();
        const waitedOn = watch.status;
        console.log(`[ask] no progress for ${STALL_MS / 1000} s (${logLabel(waitedOn)}); stopped`);
        const message = t(imagePath ? STALLED_PHOTO_TEXT : STALLED_TEXT);
        recordFailure('it stalled: no progress for a while');
        // What was written so far stays; the plain line and Retry follow it in the bubble.
        const id = bubbleId;
        setMessages((m) =>
          patchMessage(m, id, {
            text: written.slice(saidBefore.length),
            pending: false,
            failed: { message },
          }),
        );
        setProgress('');
        answerFailed = true;
        announce(message);
        // A spoken question hears it too, not only a line on a screen no one may be looking at.
        if (speak) sp.finish(message);
        return;
      }
      const r = first;
      if (r.notAddressed) {
        // Only Sidekick's name in talk not said to it: the question and its bubble go, unsaid.
        console.log(`[ask] heard line not said to Sidekick: not answered`);
        setMessages((m) => m.filter((x) => x.id !== userId && x.id !== replyId));
        setSpeakingId(null);
        setStatus('');
        setProgress('');
        return;
      }
      written = correctedText ?? r.text;
      // A file behind a pasted link (a spreadsheet, a recording, a video) carries on as the
      // chat's attachment, like the same file attached.
      if (r.attach && !att) {
        attachmentRef.current = r.attach;
        setAttachment(r.attach);
      }
      const card = r.parts ? null : cardNow();
      const stopped = stopReasonRef.current ? true : undefined;
      // Android's voice says when it has finished (onVoiceIdle); background passes wait for that.
      // A read-back is always said (it asks "Send it?"), even when answers aren't spoken.
      // So is a text the user asked to hear ("read this screen to me").
      const readBack = !!r.readBackId || !!r.speakAloud;
      awaitingVoiceRef.current =
        (speak || readBack) &&
        Platform.OS === 'android' &&
        !sp.silenced &&
        r.text.trim().length > 0 &&
        !(r.quiet && !voiced);
      readBackRef.current = r.readBackId && Platform.OS === 'android' ? r.readBackId : null;
      if (!awaitingVoiceRef.current && !sp.held) setSpeakingId(null);
      if (!stopped) answerGiven();
      // Talked over while it was written and read out: what it had said is what was cut off.
      else if (stopReasonRef.current === 'now' && sp.firstSaidAt != null) noteCutAnswer(r.text);
      const readOut = awaitingVoiceRef.current
        ? { id: replyId, q, text: r.text, momentId: r.momentId ?? r.savedId }
        : null;
      // The reply to a person who may be at risk never waits for another answer's end.
      if (sp.held && isSupportReply(r.text)) {
        cutReading(readingRef.current, false);
        interruptedRef.current = true;
        setSpeakingId(replyId);
        sp.interrupt();
      }
      if (sp.held) heldRef.current = readOut;
      else if (readOut) readingRef.current = readOut;
      if (readBack && !speak) {
        if (awaitingVoiceRef.current) setSpeakingId(replyId);
        if (r.speakAloud) startReader(r.text);
        else {
          const rb = new StreamingSpeaker(true);
          speaker.current = rb;
          rb.finish(r.text);
        }
      } else
        sp.finish(
          lateRef.current.withOwed(
            r.parts
              ? `${saidBefore}${skippedText(r.parts)}`.trimEnd()
              : // A self-evident action typed or tapped is not read out; one asked aloud is.
                r.quiet && !voiced
                ? ''
                : (card?.text ?? r.text),
            replyId,
            t('About the answer before:'),
          ),
        );
      // What is said next is taken as a reply, with no wake word (reply-window.ts): after a
      // spoken answer the voice's end opens the window; with nothing said (answers not spoken,
      // quiet hours, a card or a draft on screen) it opens now. "Cancel." right after a card
      // was taken as talk overheard (vc21), so the card stayed; the same held for every
      // answer that was only shown.
      const windowState = {
        android: Platform.OS === 'android',
        spoken: awaitingVoiceRef.current,
        // A routine's question is the app's own: it opens no microphone that was off.
        voiced: voiced && !routine,
        listening: isListening(),
      };
      if (opensReplyWindow(windowState)) SidekickNative.listenForReply?.();
      console.log(
        `[ask] reply window after ${card ? 'a card' : 'an answer'}: ${replyWindowLabel(windowState)}`,
      );
      setWebUsed((r.parts?.flatMap((x) => x.result?.web ?? []) ?? r.web ?? []).length > 0);
      // Several things: each part's bubble already shows its result; parts Stop skipped are said.
      const skipped = r.parts ? skippedText(r.parts) : '';
      const lastId = bubbleId;
      if (r.parts)
        setMessages((m) => [
          // A part Stop ended before it wrote anything leaves no bubble waiting.
          ...m.map((x) =>
            x.id === lastId && x.pending ? { ...x, pending: false, stopped: true } : x,
          ),
          ...(skipped
            ? [{ id: `${replyId}s`, role: 'assistant' as const, text: skipped, at: Date.now() }]
            : []),
        ]);
      else if (r.quiet) {
        // The tool's own status line (with Undo) says it: no answer bubble, but the faint line the
        // chat keeps after a restart stays under the question, so no request ends with nothing
        // once the status line has gone (emulator, 23 Dec). Until then it waits (after).
        const after = notices.fading();
        setMessages((m) =>
          r.text.trim()
            ? patchMessage(m, replyId, {
                text: r.text,
                pending: false,
                info: true,
                stopped,
                ...(after ? { after } : {}),
              })
            : m.filter((x) => x.id !== replyId),
        );
        setSpeakingId(null);
      } else {
        const patch = resultPatch(r, q);
        recordOffers(patch);
        setMessages((m) =>
          patchMessage(m, replyId, {
            ...patch,
            stopped,
            timing: r.ms > 0 ? { thoughtMs: r.ttftMs, answerMs: r.ms } : undefined,
            // A picture is saved with its drawing, so it is not a version of a written answer.
            ...(r.picture ? { versions: undefined, version: undefined } : {}),
          }),
        );
        keepResult(replyId, r, { ...patch, stopped }, q);
      }
      shownFinal = true;
      // Pictures in answers: the lead picture of the Wikipedia article the answer used, with its
      // credit, under the answer once it is there (web/lead-picture.ts; Online and the setting on).
      if (!stopped && !r.quiet && !r.picture && r.web?.length) {
        const web = r.web;
        void leadPictureFor(web).then((leadPicture) => {
          if (!leadPicture) return;
          setMessages((m) => patchMessage(m, replyId, { leadPicture }));
          // Kept with the saved reply, so the chat draws it again after a restart.
          keep(replyId, { leadPicture }, q);
        });
      }
      // iPhone: the model chose the camera (look) and there is no live camera to look through
      // (ADR 0006): the chat opens its camera; the shutter puts the photo in the composer with the
      // question, and Send asks.
      if (r.openCamera) {
        const allowed = permission?.granted || (await requestPermission()).granted;
        if (allowed) setUseCamera(true);
        setQuestion(q === DEFAULT_PHOTO_QUESTION ? '' : q);
        setMessages((m) =>
          patchMessage(m, replyId, { text: allowed ? IPHONE.cameraOpened : IPHONE.takePhotoFirst }),
        );
        if (!allowed) setStatus(t('Camera permission is needed.'));
      }
      if (r.momentId != null) setMessages((m) => patchMessage(m, userId, { momentId: r.momentId }));
      if (!speak) conversation.current.answered(Date.now());
      setStatus('');
      setProgress('');
      announce(finishedAnnouncement(r.text, speak || readBack));
      const src = r.sources.length ? ` · ${r.sources.length} memories` : '';
      // Spoken: how long from the question reaching the app to the voice starting (the native
      // log says how long after the speech ended the question arrived).
      const voiceMs = sp.firstSaidAt != null ? sp.firstSaidAt - at : null;
      const heardToWordMs =
        voiceChatRef.current && sp.firstSaidAt != null && heardAtMs
          ? sp.firstSaidAt - heardAtMs
          : null;
      console.log(
        `[ask] ${imagePath ? 'photo' : 'text'} ${r.ms} ms ttft ${r.ttftMs} ms${src}` +
          (voiceMs != null ? ` · voice after ${voiceMs} ms` : '') +
          (heardToWordMs != null ? ` · [voice] line heard to first word ${heardToWordMs} ms` : ''),
      );
      startTimes.mark('first answer');
    } catch (e) {
      setSpeakingId(null);
      setProgress('');
      answerFailed = true;
      const stopped = stopReasonRef.current ? true : undefined;
      // Stopped (Stop, Send now, talking over it): the cancelled pass is no failure to report.
      // Failed: a plain line with Retry in the bubble; the technical cause only in the local log.
      const id = bubbleId;
      setMessages((m) =>
        patchMessage(m, id, {
          pending: false,
          stopped,
          failed: stopped ? undefined : { message: answerFailure(e) },
        }),
      );
      console.log(`[ask] ${stopped ? 'stopped' : 'failed'}: ${errorLabel(e)}`);
      if (!stopped) recordFailure(answerFailure(e));
      if (!stopped) announce(answerFailure(e));
    } finally {
      setInflight(null);
      if (tick) clearInterval(tick);
      holdLiveCamera(false);
      endAsk();
      setScreenNow(null);
      // The screen was asked about and answered: it is spent (screenStaysAfter).
      if (
        grab &&
        !screenStaysAfter({
          answered: !!written.trim() && !stopReasonRef.current,
          failed: answerFailed,
        })
      )
        setScreen(null);
      owedRef.current = unansweredAfter(owed, {
        question: q,
        text: written,
        stopped: stopReasonRef.current,
        failed: answerFailed,
      });
      stopReasonRef.current = null;
      if (!windingRef.current) answerOver();
      if (replyTo)
        SidekickNative.kvSet(
          answerKey(replyTo.token),
          (written || t(FAILED_TEXT)).slice(0, MAX_ANSWER_CHARS),
        );
      busyRef.current = false;
      // It failed or was no question while it waited for the voice: nothing more of it comes.
      if (sp.held) sp.end();
      // Nothing is being written now: no bubble keeps its "writing" dot (chat-logic.ts).
      setMessages(settlePending);
      if (newChatAfterRef.current) {
        newChatAfterRef.current = false;
        startNewChat();
      }
      // Spoken answers release on onVoiceIdle; nothing spoken (or an error) releases now.
      if (!awaitingVoiceRef.current) releaseBackground();
      // A correction no answer said on its way (it failed, was stopped or came at its very end).
      const owedLine = awaitingVoiceRef.current
        ? null
        : lateRef.current.take(t('About the answer before:'));
      if (owedLine) sayLateRef.current(owedLine);
      setPhase('idle');
      setTimeout(() => pumpRef.current(), 0);
    }
  };

  /**
   * Nothing was asked after talking over the answer (the words were cut off or not heard): the
   * chat says so plainly, instead of an empty stopped answer and no reply. Questions it stopped
   * before a word stay owed and are answered with the next one.
   */
  const bargeQuiet = () => {
    const wait = bargeWaitRef.current;
    bargeWaitRef.current = null;
    if (!wait || busyRef.current) return;
    // Nobody spoke after all: the lines that waited go on (with a stopped question still owed).
    if (queueRef.current.length) return pumpRef.current();
    // A question the barge-in stopped before its first word is still owed: nobody spoke after the
    // interruption (noise, the phone's own voice), so it is answered now, never dropped.
    if (owedRef.current.length) {
      const again = owedRef.current.join('\n\n');
      owedRef.current = [];
      console.log('[ask] barge-in: nothing heard after it; the stopped question is asked again');
      setStatus('');
      void askRef.current(again, true);
      return;
    }
    console.log(
      `[ask] barge-in: no question heard within ${BARGE_WAIT_MS / 1000} s; ${owedRef.current.length} owed`,
    );
    setMessages((m) => quietAfterBargeIn(m, wait.replyId, Date.now()));
    setStatus('');
  };

  /** Idle: the next queued message is answered (one being edited waits). */
  const pump = () => {
    // One answer waits for the voice at a time; and what is said over an answer goes first.
    if (busyRef.current || speaker.current?.held || bargeWaitRef.current) return;
    const { next, rest } = takeNext(queueRef.current, editingQueuedRef.current);
    if (!next) return;
    setQueue(() => rest);
    void ask(undefined, next.followUp, next.offRecord, undefined, next);
  };

  /** Send now on a queued message (with the box's text, if it was being edited). */
  const sendQueuedNow = (id: string) => {
    if (editingQueuedRef.current === id) {
      setQueue((qq) => sendNowEdit(qq, id, questionRef.current));
      setQuestion('');
      setEditingQueued(null);
    }
    if (!queueRef.current.some((m) => m.id === id)) return;
    setQueue((qq) => toFront(qq, id));
    if (busyRef.current) return stop('now');
    // Now: not after the answers still being read out.
    clearBargeWait();
    dropHeld();
    speaker.current?.stop();
    awaitingVoiceRef.current = false;
    pump();
  };

  const editQueuedMessage = (id: string) => {
    const m = queueRef.current.find((x) => x.id === id);
    if (!m) return;
    if (editingRef.current) setEditing(null);
    // What was typed is never replaced: another message being edited keeps its edit, a draft in
    // the box is kept after the words being edited.
    const box = questionRef.current;
    const other = editingQueuedRef.current;
    if (other && other !== id) setQueue((qq) => sendNowEdit(qq, other, box));
    setQuestion(other && other !== id ? (m.label ?? m.text) : editBoxText(box, m.label ?? m.text));
    setEditingQueued(id);
  };

  const removeQueued = (id: string) => {
    setQueue((qq) => withoutQueued(qq, id));
    if (editingQueuedRef.current === id) {
      setEditingQueued(null);
      setQuestion('');
    }
  };

  /**
   * Typed on another page (the docked Ask Sidekick bar, chat-bridge.ts): it is this chat's next
   * message, queued like any other while an answer is being written.
   */
  const askFromElsewhere = (
    text: string,
    extra?: { label?: string; where?: string; setting?: string },
  ) => {
    const at = Date.now();
    const m: QueuedMessage = {
      id: `q${at}`,
      text,
      at,
      spoken: false,
      followUp: false,
      offRecord: offRecordRef.current,
      ...(extra?.label ? { label: extra.label } : {}),
      ...(extra?.where ? { where: extra.where } : {}),
      ...(extra?.setting ? { setting: extra.setting } : {}),
    };
    if (busyRef.current) queueMessage(m, false);
    else void ask(undefined, false, m.offRecord, undefined, m);
  };

  /**
   * ‹ › on an answer Try again kept versions of: shows the next or previous one, and that one
   * becomes the answer the model's chat and memory hold (chooseAnswerVersion), so a follow-up
   * question is about what is on screen. Off the record nothing is stored, so only the view
   * changes.
   */
  const flipVersion = (id: string, step: 1 | -1) => {
    const apply = (f: (msgs: ChatMessage[]) => ChatMessage[]) => {
      messagesRef.current = f(messagesRef.current);
      setMessages(f);
    };
    versionWorkRef.current = versionWorkRef.current.then(async () => {
      const msgs = messagesRef.current;
      const i = msgs.findIndex((x) => x.id === id);
      const m = msgs[i];
      const q = msgs[i - 1];
      if (!m?.versions || m.pending || q?.role !== 'user') return;
      const next = withVersion(m, (m.version ?? m.versions.length - 1) + step);
      if (next === m) return;
      apply((all) => all.map((x) => (x.id === id ? next : x)));
      announce(
        t('Version {i} of {n}', { i: (next.version ?? 0) + 1, n: next.versions?.length ?? 1 }),
      );
      if (m.offRecord) return;
      const momentId = await chooseAnswerVersion({
        question: q.text,
        at: m.at,
        from: m.failed ? undefined : { text: m.text, momentId: m.momentId },
        to: next.failed ? undefined : next.text,
        shown: { card: next.card, shown: shownOf(withoutBarredOffers(next, q.text)) },
      }).catch((e) => {
        console.log(`[chat] keeping the shown version failed: ${errorLabel(e)}`);
        return m.momentId;
      });
      apply((all) => patchMessage(patchMessage(all, id, { momentId }), q.id, { momentId }));
    });
  };
  // Long-press on a message: Edit, Try again (last exchange only) or Read aloud.
  /**
   * Delete a message and the other half of its exchange, whichever exchange it is: out of the
   * chat and memory, and out of the model's chat, which starts fresh from what is left
   * (assistant.ts forgetExchange). An older exchange may be inside the chat's running summary; it
   * is rebuilt from the other exchanges shown, and the dialog says so.
   */
  const deleteMessage = (m: ChatMessage) => {
    const all = messagesRef.current;
    const gone = new Set(exchangeOf(all, m.id).map((x) => x.id));
    if (!gone.size) return;
    const q = all.find((x) => gone.has(x.id) && x.role === 'user');
    const a = all.find((x) => gone.has(x.id) && x.role === 'assistant');
    const latest = lastExchange(all);
    const isLast = !!latest && gone.has(latest.reply.id);
    showDialog(
      t('Delete this exchange?'),
      isLast
        ? t('The question and its answer leave the chat and memory.')
        : t(
            'The question and its answer leave the chat and memory. If the chat’s running summary held it, the summary is written again from what is left.',
          ),
      [
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: () => {
            haptic('tap');
            void (async () => {
              const ids = [q?.momentId, a?.momentId].filter((x): x is number => x != null);
              let how: Awaited<ReturnType<typeof forgetExchange>> = 'kept';
              if (q && a && !a.failed && !a.pending)
                how = await forgetExchange(
                  { q: q.text, a: a.text, momentIds: [...new Set(ids)] },
                  exchangesShown(all.filter((x) => !gone.has(x.id))),
                ).catch(() => 'kept' as const);
              setMessages((cur) => cur.filter((x) => !gone.has(x.id)));
              if (how !== 'kept')
                notices.post({
                  key: 'deleted-summary',
                  kind: 'info',
                  fadeMs: 10_000,
                  text:
                    how === 'rebuilt'
                      ? t('Deleted. The chat’s summary is being written again without it.')
                      : t('Deleted. The chat’s summary was cleared, as it could have held it.'),
                });
            })();
          },
        },
        { text: t('Cancel'), style: 'cancel' },
      ],
    );
  };

  const onMessageAction = (m: ChatMessage, action: MessageAction) => {
    if (action === 'shareFrom') {
      // The chat from this message to its end, as it stands now: as text or as a PDF.
      const all = messagesRef.current;
      const n = sharedCount(all, m.id);
      if (!n) return;
      showDialog(
        t('Share chat from here'),
        n === 1 ? t('1 message, up to the latest.') : t('{n} messages, up to the latest.', { n }),
        [
          {
            text: t('As text'),
            onPress: () => void Share.share({ message: chatAsText(all, m.id) }).catch(() => {}),
          },
          {
            text: t('As a PDF'),
            onPress: () => void shareAsPdf(chatAsText(all, m.id, true), 'Sidekick chat'),
          },
          { text: t('Cancel'), style: 'cancel' },
        ],
      );
      return;
    }
    if (busyRef.current) return;
    if (action === 'read') {
      // The speaker is a toggle: while this message is read out, it stops the voice.
      if (speakingId === m.id) {
        mute();
        return;
      }
      dropHeld();
      speaker.current?.stop();
      const sp = new StreamingSpeaker(true);
      speaker.current = sp;
      // Android says when the voice is done (onVoiceIdle clears the mute button).
      setSpeakingId(Platform.OS === 'android' ? m.id : null);
      sp.finish(m.text);
      return;
    }
    if (action === 'previous' || action === 'next') {
      flipVersion(m.id, action === 'next' ? 1 : -1);
      return;
    }
    if (action === 'delete') {
      deleteMessage(m);
      return;
    }
    const x = lastExchange(messagesRef.current);
    if (!x || (x.question.id !== m.id && x.reply.id !== m.id)) return;
    if (action === 'edit') {
      setQuestion(x.question.text);
      setEditing(x);
      return;
    }
    const spokenText = x.question.spoken ? x.question.text : undefined;
    void ask(spokenText, false, offRecordRef.current, {
      ...againOf(x),
      ...(action === 'lookup' ? { lookup: true } : {}),
    });
  };
  const actionRef = useRef(onMessageAction);
  const messageAction = useCallback(
    (m: ChatMessage, a: MessageAction) => actionRef.current(m, a),
    [],
  );
  const redoable = useMemo(() => (busy ? null : lastExchange(messages)), [busy, messages]);

  useEffect(() => {
    actionRef.current = onMessageAction;
    askRef.current = (q: string, followUp?: boolean, heard?: Heard) =>
      void ask(q, followUp, undefined, undefined, undefined, heard);
    // After Allow on a permission card: the request it stopped is asked again, its answer taking
    // the place of the "I need…" reply when that is still the last one (continue-request.ts).
    setRerunner((q) => {
      const x = busyRef.current ? null : lastExchange(messagesRef.current);
      if (x && (x.question.asked ?? x.question.text) === q)
        void ask(undefined, false, offRecordRef.current, againOf(x));
      else void ask(q);
    });
    sendTypedRef.current = () => void ask();
    routineAskRef.current = (q: string) => ask(q);
    holdEndRef.current = (end) => void holdEnd(end);
    holdStartRef.current = (free, maxMs) => void holdStart(free, maxMs);
    pumpRef.current = pump;
    loadOlderRef.current = loadOlder;
    askElsewhereRef.current = askFromElsewhere;
    stopRef.current = stop;
    bargeQuietRef.current = bargeQuiet;
  });

  // Capture from the widget: one photo, no voice note; the camera closes again after.
  const quickCapture = async () => {
    if (!cameraOn) {
      setStatus(t('Allow the camera to capture.'));
      return;
    }
    if (notSaved()) return;
    try {
      const at = Date.now();
      const pic = await camera.current?.takePictureAsync({ quality: 0.8, shutterSound: false });
      const path = stripFile(pic?.uri);
      if (!path) throw new Error('no photo');
      await capturePhoto(path, null, at);
      toGallery(path);
      setStatus(t('Saved photo'));
    } catch (e) {
      setStatus(t("Couldn't save. {reason}", { reason: friendlyMessage(e) }));
    } finally {
      setUseCamera(false);
      setCameraReady(false);
    }
  };

  const saveScreen = async () => {
    if (notSaved()) return;
    if (!screen?.shot) {
      setStatus(t('No screenshot to save (the app on screen may block them).'));
      return;
    }
    try {
      await capturePhoto(screen.shot, screenNote(screen.text), screen.at);
      setStatus(t('Saved screenshot'));
    } catch (e) {
      setStatus(t("Couldn't save. {reason}", { reason: friendlyMessage(e) }));
    }
  };

  // "Read aloud" on the screenshot bar: the screen's words (its views' text, else read from the
  // screenshot on the phone), shown in the chat and spoken.
  const readScreen = async () => {
    if (!screen || busyRef.current) return;
    const at = Date.now();
    setStatus(t('Reading the screen…'));
    const words = (await screenWords(screen).catch(() => '')) || NO_WORDS;
    setStatus('');
    const id = `a${at}`;
    setMessages((m) => [...m, { id, role: 'assistant', text: words, at }]);
    setSpeakingId(Platform.OS === 'android' ? id : null);
    startReader(words);
  };

  // "Pick a part": the box is cut out of the screenshot (a new file) and asked about instead.
  const cropScreen = async (box: Box) => {
    setCropping(false);
    if (!screen?.shot || !SidekickNative.photoEdit) return;
    try {
      const r = await SidekickNative.photoEdit(screen.shot, 'rect', { ...box }, null);
      setScreen({ ...screen, shot: r.path, text: '', cropped: true, at: Date.now() });
    } catch (e) {
      console.log(`[screen] crop failed: ${errorLabel(e)}`);
      setStatus(t("Couldn't cut that part out."));
    }
  };

  useEntry(
    entry,
    (kind) => entryReady(kind, { cameraOn, cameraReady }),
    (e) => {
      // App icon shortcuts: live camera, Listen on.
      if (e.kind === 'camera') return void (live ? undefined : toggleLive());
      if (e.kind === 'listenmode') return void (listening ? undefined : toggleListening());
      // The app icon's Interpreter shortcut: opens with the language used last, or asks which.
      if (e.kind === 'interpret') {
        const at = Date.now();
        const text = openInterpreterShortcut();
        setMessages((m) => [...m, { id: `a${at}`, role: 'assistant', text, at }]);
        return;
      }
      // iPhone App Intents: a question from Siri or Shortcuts, or "What am I looking at?" (on
      // iPhone that opens the camera; the next send takes the photo).
      if (e.kind === 'ask') {
        // From the Shortcuts action that hands the answer back: remembered until it is asked.
        if (e.text && e.reply) intentReplyRef.current = { token: e.reply, q: e.text };
        return void (e.text ? ask(e.text) : undefined);
      }
      // "Add a note" / "Remember this": kept as given, no model (intent-keep.ts).
      if (e.kind === 'note' || e.kind === 'remember') {
        const kind = e.kind;
        void keepFromIntent(kind, e.text ?? '', offRecordRef.current).then((text) => {
          const at = Date.now();
          setMessages((m) => [...m, { id: `k${at}`, role: 'assistant', text, at }]);
        });
        return;
      }
      if (e.kind === 'look') return void ask(DEFAULT_PHOTO_QUESTION);
      if (e.kind === 'capture') {
        // Stays open (the entry is cleared next) until the photo is saved.
        setUseCamera(true);
        return void quickCapture();
      }
      if (e.kind === 'screen') {
        const grab = parseScreenGrab(SidekickNative.kvGet(ASSIST_KEY));
        SidekickNative.kvSet(ASSIST_KEY, null);
        if (!grab) {
          setStatus(
            t(
              "Couldn't read the screen (the app on screen may block it, or Read the screen text is off in Settings).",
            ),
          );
          return;
        }
        // Sidekick's own screen was under the key: the question is asked alone.
        if (grab.own) console.log('[entry] the screen is the app itself: not attached');
        else setScreen(grab);
      }
      // Opened from outside, nobody pressed the mic: a tentative listening (see entryListenRef).
      // The microphone opens once the app is in front: opened while it was still coming forward,
      // Android gave it silenced audio and the spoken question was never heard (Pixel 5, 20 Dec).
      void whenInFront(
        () => String(AppState.currentState),
        (cb) => AppState.addEventListener('change', cb),
      ).then(() => holdStart(true, HANDS_FREE_MAX_MS, true, 'assist-entry'));
    },
    onEntryHandled,
  );

  const mute = () => {
    reader.current?.stop();
    // A stop by the person only stops the voice: nothing listens afterwards.
    userStoppedVoiceRef.current = Platform.OS === 'android';
    // Android says the voice is idle a moment after the stop; if it never does, forget the flag.
    setTimeout(() => (userStoppedVoiceRef.current = false), 2500);
    voiceChatQuietRef.current = true;
    readBackRef.current = null;
    dropHeld();
    speaker.current?.stop();
    setSpeakingId(null);
    conversation.current.answered(Date.now());
    if (awaitingVoiceRef.current) {
      awaitingVoiceRef.current = false;
      if (!busyRef.current) releaseBackground();
    }
  };

  /**
   * The header's speaker button: while an answer is read out it stops the voice and turns spoken
   * answers off (a mute); otherwise it switches "Speak answers" on or off.
   */
  const toggleSpeaker = () => {
    haptic('tap');
    if (speakingId !== null) {
      mute();
      updateSettings({ speakAnswers: false });
      return;
    }
    updateSettings({ speakAnswers: !getSettings().speakAnswers });
  };

  /**
   * New chat (header menu): the screen clears and the model starts a fresh chat; memories stay
   * and nothing saved is deleted (assistant.ts startNewChat). An answer being written stops.
   */
  const newChat = () => {
    // An answer being written stops first; the fresh chat starts once it has ended, so the
    // stopped answer isn't recorded into the new one.
    if (busyRef.current) {
      newChatAfterRef.current = true;
      stop();
    } else startNewChat();
    // The new chat starts with nothing attached: an attachment kept answered unrelated questions
    // from the old file (phone, vc17). The answer being written keeps its own copy.
    closeAttachment();
    dropPhoto();
    dropMore();
    setScreen(null);
    // A text read aloud, or left paused, ends with its chat.
    reader.current?.stop();
    clearBargeWait();
    setQueue(() => []);
    owedRef.current = [];
    lastReplyRef.current = null;
    if (editingRef.current) setEditing(null);
    if (editingQueuedRef.current) {
      setEditingQueued(null);
      setQuestion('');
    }
    setMessages([]);
    setStatus('');
    setProgress('');
    olderRef.current.more = false;
    setFreshFrom(null);
    followRef.current = true;
    setShowJump(false);
  };
  newChatRef.current = newChat;

  /** Scrolled to the top: the exchanges before the oldest one on screen (since the last New chat). */
  const loadOlder = (fromNow = false) => {
    const o = olderRef.current;
    if (!o.more || o.loading) return;
    // A clean view with nothing loaded yet starts from the newest exchange saved.
    const before = oldestSavedAt(messagesRef.current) ?? (fromNow ? Date.now() + 1 : undefined);
    if (before === undefined) return void (o.more = false);
    o.loading = true;
    loadChatHistory(HISTORY_EXCHANGES, before)
      .then((h) => {
        o.more = h.length > 0;
        const ids = new Set(messagesRef.current.map((m) => m.id));
        const fresh = h.filter((m) => !ids.has(m.id));
        if (fresh.length) {
          holdView();
          setMessages((now) => [...fresh, ...now]);
        } else if (fromNow) setFreshFrom(null);
      })
      .catch((e) => console.log(`[chat] older history failed: ${errorLabel(e)}`))
      .finally(() => {
        o.loading = false;
      });
  };

  /** "Earlier conversation": the clean view lets go of what came before, newest first. */
  const showEarlier = () => {
    // Only makes the earlier messages available above: the view stays exactly where it is.
    holdView();
    setFreshFrom(null);
    if (oldestSavedAt(messagesRef.current) === undefined) loadOlder(true);
  };

  /**
   * Opens the exchange saved as [momentId] in the chat: it is loaded (page by page) when it is
   * older than what is on screen, scrolled to and marked for a moment.
   */
  const jumpToMoment = async (momentId: number) => {
    setFreshFrom(null);
    followRef.current = false;
    setShowJump(true);
    if (!messageOfMoment(messagesRef.current, momentId)) {
      const { older } = await loadUntilMoment(momentId, messagesRef.current, (before) =>
        loadChatHistory(HISTORY_EXCHANGES * 3, before, { all: true }),
      ).catch(() => ({ older: [] as ChatMessage[] }));
      if (older.length) setMessages((now) => [...older, ...now]);
    }
    const target = messageOfMoment(messagesRef.current, momentId);
    if (!target) return;
    setMarked(target.id);
    setTimeout(() => setMarked((m) => (m === target.id ? null : m)), 2500);
    // After the history above has been drawn.
    setTimeout(() => {
      const node = messageViews.current.get(target.id);
      const inner = scroll.current?.getInnerViewRef();
      if (!node || !inner) return;
      node.measureLayout(
        inner as never,
        (_x: number, y: number) =>
          scroll.current?.scrollTo({ y: Math.max(0, y - 24), animated: true }),
        () => {},
      );
    }, 120);
  };
  const jumpRef = useRef(jumpToMoment);
  jumpRef.current = jumpToMoment;
  useEffect(() => onJumpRequest((id) => void jumpRef.current(id)), []);

  // Leaving the chat (another page, the app in the background) stops the voice.
  useEffect(() => {
    if (focused) return;
    speaker.current?.stop();
    setSpeakingId(null);
  }, [focused]);
  useEffect(() => () => speaker.current?.stop(), []);

  // The screen stays awake only in live modes (camera, voice chat), not while idle.
  const liveMode = cameraOn || voiceChat;
  useEffect(() => {
    if (!liveMode) return;
    void activateKeepAwakeAsync('chat-live').catch(() => {});
    return () => void deactivateKeepAwake('chat-live').catch(() => {});
  }, [liveMode]);

  // Back after a few hours: the chat is clean again, as on a fresh open (unless mid-answer).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      const msgs = messagesRef.current;
      const last = msgs.at(-1);
      if (!last || msgs.some((m) => m.pending)) return;
      if (openingView(last.at, Date.now()) === 'fresh') {
        setFreshFrom(Date.now());
        olderRef.current.more = true;
        followRef.current = true;
        setShowJump(false);
        scroll.current?.scrollTo({ y: 0, animated: false });
      }
    });
    return () => sub.remove();
  }, []);

  /** Follows the answer only while the chat is at its end; scrolled up, a ↓ button jumps back. */
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const at = {
      offsetY: contentOffset.y,
      contentHeight: contentSize.height,
      viewHeight: layoutMeasurement.height,
    };
    scrollYRef.current = contentOffset.y;
    const bottom = nearBottom(at);
    // A programmatic scroll to the end passes through positions short of it: only the user's
    // own scrolling stops the following.
    if (bottom) followRef.current = true;
    else if (draggingRef.current) followRef.current = false;
    setShowJump(!followRef.current);
    if (draggingRef.current) loadAtTop(at);
  };
  /** At the top of a chat longer than the screen: older messages load (or "Earlier conversation"). */
  const loadAtTop = (at: ScrollMetrics) => {
    if (!nearTop(at) || at.contentHeight <= at.viewHeight) return;
    if (freshFromRef.current !== null) showEarlier();
    else loadOlder();
  };
  // A fling that stops at the top is often not seen by onScroll (it is throttled, and the last
  // event can come after the drag flag is off), so the end of the drag or fling checks again.
  const scrolledTo = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    loadAtTop({
      offsetY: contentOffset.y,
      contentHeight: contentSize.height,
      viewHeight: layoutMeasurement.height,
    });
  };
  const jumpToEnd = () => {
    followRef.current = true;
    setShowJump(false);
    scroll.current?.scrollToEnd({ animated: true });
  };

  // The bar's dot pulses only while an answer is being written (ReplyState.tsx).
  useEffect(() => {
    chatBridge.publish(chatTail(messages, busy ? progress : undefined, queue.length));
  }, [messages, progress, busy, queue.length]);

  // Earlier chat is open: a rule marks where it ended and this conversation began.
  const divider = useMemo(
    () => (freshFrom === null ? sessionDivider(messages, sessionStart, Date.now()) : null),
    [messages, freshFrom, sessionStart],
  );

  // Messages and notices in time order: a notice sits where it happened.
  const items = useMemo(
    () =>
      [
        // Off the record opens a blank view: only what is said in it shows (the main chat is not
        // drawn, though the model still has it as context, and it is back when this is left).
        ...(offRecord ? messages.filter((m) => m.offRecord) : visibleFrom(messages, freshFrom)).map(
          (m) => ({ at: m.at, key: m.id, m }),
        ),
        ...noticeList.map((n) => ({ at: n.at, key: `n:${n.key}`, n })),
        ...(divider && !offRecord
          ? [{ at: divider.at, key: 'session-divider', divider: divider.label }]
          : []),
        // Where Off the record began, at the top of its blank view.
        ...(offRecord && offStart !== null
          ? [
              {
                at: offStart,
                key: 'off-divider',
                divider: offRecordDivider(offStart),
                off: true,
              },
            ]
          : []),
      ].sort((a, b) => a.at - b.at),
    [messages, noticeList, freshFrom, divider, offRecord, offStart],
  );
  const headings = useMemo(() => dayHeadings(items), [items]);

  const chips = composerChips(photo, filePending ? attachment : null, more);
  const removeChip = (key: string) => {
    if (key.startsWith('x')) return dropMore(key);
    if (key.startsWith('p')) dropPhoto();
    else closeAttachment();
    // The newest one removed: the one attached before it takes its place.
    const last = moreRef.current.at(-1);
    if (!last) return;
    setMore(moreRef.current.slice(0, -1));
    if (last.input.kind === 'photo')
      setPhoto({
        path: last.input.path,
        at: Number(last.key.slice(1)),
        from: last.camera ? 'camera' : 'picked',
      });
    else {
      attachmentRef.current = last.input.attachment;
      setAttachment(last.input.attachment);
      setFilePending(true);
    }
  };

  // An empty chat: a few things to try (the same ones as the first-run hello).

  const placeholder = photo
    ? photo.from === 'camera'
      ? DEFAULT_PHOTO_QUESTION
      : SHARED_QUESTION
    : attachment
      ? t('Ask about it')
      : screen
        ? screen.shared
          ? SHARED_QUESTION
          : SCREEN_QUESTION
        : offRecord
          ? t('Ask off the record')
          : t('Ask Sidekick');

  return (
    <ForceScheme scheme={dark ? 'dark' : 'light'}>
      <SafeAreaView
        edges={keyboardUp ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}
        style={[styles.flex, { backgroundColor: theme.bg }]}
      >
        {focused ? <StatusBar style={dark ? 'light' : 'dark'} /> : null}
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          <ChatHeader
            theme={theme}
            offRecord={offRecord}
            onOffRecord={requestOffRecord}
            listening={listening}
            onListen={() => askBeforeContextOff(listening, () => void toggleListening())}
            onQuickContext={() => askBeforeContextOff(listening || live, () => void quickContext())}
            webUsed={webUsed}
            live={live}
            onToggleLive={() => askBeforeContextOff(live, () => void toggleLive())}
            speakOn={speakOn}
            speaking={speakingId !== null}
            onSpeaker={toggleSpeaker}
            tasks={openCount(taskList)}
            tasksProgress={tasksProgress(taskList)}
          />

          {/* The screen from top to bottom, always in this order (each part only when in use):
              header (with the Off the record banner) · camera (preview or live feed) · Listen
              (its first-use notice, then the live conversation) · the chat, which is the only
              part that scrolls (greeting or messages and notices, queued messages, status) ·
              what the next message is about (attached file or screenshot bar) · editing banner ·
              photo / file waiting to be sent · the composer. Everything fixed lines up on the
              same side margin. */}
          {/* Live camera memory (the video button at the top): the newest frame above the chat. */}
          {live ? (
            <View style={styles.cameraBox}>
              <LiveFrame />
              <LiveStatus visible={focused} />
              <View style={styles.liveBar} pointerEvents="box-none">
                <IconButton
                  name="close"
                  size={22}
                  color={MEDIA.onMedia}
                  style={styles.liveClose}
                  onPress={stopLiveCamera}
                  accessibilityLabel={t('Live camera on. Tap to stop.')}
                />
                <View style={styles.liveToggle}>
                  <View style={styles.liveText}>
                    <View style={styles.liveTitle}>
                      <View style={styles.liveDot} />
                      <AppText variant="label" tone="onMedia">
                        {platformText('liveSwitch')}
                      </AppText>
                    </View>
                    <AppText variant="caption" tone="onMedia">
                      {platformText('liveSwitchHint')}
                    </AppText>
                  </View>
                </View>
              </View>
            </View>
          ) : null}

          {/* The camera button (bottom left): one photo, in a full-screen camera. */}
          <Modal
            visible={cameraOn}
            animationType="fade"
            statusBarTranslucent
            navigationBarTranslucent
            onRequestClose={() => void toggleCamera()}
          >
            <View style={styles.cameraFull}>
              <AskCameraView
                ref={camera}
                onReady={() => setCameraReady(true)}
                mute={clipMute}
                count={shotCount}
                filming={filming}
                capturing={capturing}
                onClose={() => {
                  if (reviewing) SidekickNative.deleteFile(reviewing);
                  setReviewing(null);
                  void toggleCamera();
                }}
                onShutter={() => void takeShot()}
                onShutterHold={captureStart}
                onShutterRelease={() => void captureEnd()}
                onGallery={() => {
                  setUseCamera(false);
                  setCameraReady(false);
                  attachFile();
                }}
                review={reviewing}
                onUse={() => {
                  if (reviewing) {
                    attachPhoto({ path: reviewing, at: Date.now(), from: 'camera' });
                    toGallery(reviewing);
                  }
                  setReviewing(null);
                  setUseCamera(false);
                  setCameraReady(false);
                }}
                onRetake={() => {
                  if (reviewing) SidekickNative.deleteFile(reviewing);
                  setReviewing(null);
                }}
              />
            </View>
          </Modal>

          {listenIntro && listening ? (
            <ListenIntro
              text={listenIntroText(getSettings())}
              onDismiss={() => setListenIntro(false)}
            />
          ) : null}
          {modeHint ? <ListenIntro text={modeHint} onDismiss={() => setModeHint(null)} /> : null}
          <VideoReadingRows />
          <LiveConversation listening={listening} compact={cameraOn} visible={focused} />

          <View style={styles.flex}>
            <ScrollView
              ref={scroll}
              testID="chat"
              style={styles.flex}
              contentContainerStyle={styles.chat}
              onContentSizeChange={(_w, h) => {
                contentHRef.current = h;
                const to = anchor.settle(h);
                if (to !== null) {
                  scroll.current?.scrollTo({ y: to, animated: false });
                  return;
                }
                if (!followRef.current) return;
                // The first draw (and a clean view) opens at the end without a visible scroll.
                const first = !openedRef.current;
                if (historyReady) openedRef.current = true;
                scroll.current?.scrollToEnd({ animated: !first });
              }}
              // The view got shorter or taller (the keyboard opened, the text box grew): a chat that
              // was following its end stays at it, so the last message is never left under the box.
              onLayout={() => {
                if (followRef.current && openedRef.current)
                  scroll.current?.scrollToEnd({ animated: false });
              }}
              onScroll={onScroll}
              scrollEventThrottle={100}
              onScrollBeginDrag={() => (draggingRef.current = true)}
              onScrollEndDrag={(e) => {
                draggingRef.current = false;
                scrolledTo(e);
              }}
              onMomentumScrollBegin={() => (draggingRef.current = true)}
              onMomentumScrollEnd={(e) => {
                draggingRef.current = false;
                scrolledTo(e);
              }}
              // Older history added above keeps what is being read in place (ScrollAnchor).
              keyboardShouldPersistTaps="handled"
              // Scrolling the chat (or a tap on empty space) puts the keyboard away.
              keyboardDismissMode="on-drag"
              // Pull down at the top: older messages load (or "Earlier conversation" opens).
              refreshControl={
                <RefreshControl
                  refreshing={false}
                  onRefresh={() => (freshFromRef.current !== null ? showEarlier() : loadOlder())}
                />
              }
              // Android: messages scrolled out of sight leave the drawn tree (as FlatList does), so
              // a redraw (a streaming answer, the reply dots) does not walk the whole history.
              removeClippedSubviews={Platform.OS === 'android'}
            >
              {!offRecord && (freshFrom !== null || items.length > 0) ? (
                <View style={styles.earlier}>
                  {freshFrom !== null ? (
                    <Tappable
                      target
                      feedback="dim"
                      onPress={showEarlier}
                      accessibilityRole="button"
                      accessibilityLabel={t('Earlier conversation')}
                      accessibilityHint={t('Shows what was said before')}
                    >
                      <AppText variant="bodySmall" style={{ color: theme.faint }}>
                        {t('Earlier conversation')}
                      </AppText>
                    </Tappable>
                  ) : null}
                </View>
              ) : null}
              {items.length === 0 && historyReady ? (
                offRecord ? (
                  <AppText style={[styles.empty, { color: theme.faint }]}>
                    {t('Nothing you say here is saved.')}
                  </AppText>
                ) : (
                  <View style={styles.greeting}>
                    <AppText variant="title" style={{ color: theme.text }}>
                      {t('How can I help?')}
                    </AppText>
                    <AppText style={{ color: theme.faint }}>
                      {t('Ask anything, or tap the camera.')}
                    </AppText>
                  </View>
                )
              ) : null}
              {items.map((it) =>
                'm' in it && it.m ? (
                  <View
                    key={it.key}
                    ref={(r) => void messageViews.current.set(it.m.id, r as never)}
                    collapsable={false}
                    style={
                      marked === it.m.id
                        ? [styles.marked, { backgroundColor: theme.card }]
                        : undefined
                    }
                  >
                    {headings.has(it.key) ? (
                      <AppText
                        variant="bodySmall"
                        style={[styles.day, { color: theme.faint }]}
                        accessibilityRole="header"
                      >
                        {headings.get(it.key)}
                      </AppText>
                    ) : null}
                    <MessageBubble
                      m={it.m}
                      theme={theme}
                      speaking={speakingId === it.m.id}
                      onMute={speakingId === it.m.id ? mute : undefined}
                      redo={redoable?.question.id === it.m.id || redoable?.reply.id === it.m.id}
                      onAction={messageAction}
                      progress={
                        // The dot pulses only while an answer is being written and the chat is
                        // in front (under another page, the docked bar shows it instead).
                        it.m.pending && !it.m.text && phase !== 'idle' && focused
                          ? progress
                          : undefined
                      }
                    />
                    {it.m.draftId ? <DraftCard id={it.m.draftId} theme={theme} /> : null}
                    {it.m.textResult && !it.m.pending && it.m.text ? (
                      <TextResultActions
                        text={it.m.text}
                        canReplace={!!attachment?.replaceable}
                        onReplace={() => replaceInApp(it.m.text)}
                      />
                    ) : null}
                  </View>
                ) : 'divider' in it && it.divider ? (
                  <View
                    key={it.key}
                    style={styles.divider}
                    accessible
                    accessibilityLabel={it.divider}
                  >
                    <View style={[styles.rule, { backgroundColor: theme.border }]} />
                    {'off' in it && it.off ? (
                      <Icon name="offRecord" size={16} color={theme.accent} />
                    ) : null}
                    <AppText
                      variant="bodySmall"
                      style={{ color: 'off' in it && it.off ? theme.accent : theme.faint }}
                    >
                      {it.divider}
                    </AppText>
                    <View style={[styles.rule, { backgroundColor: theme.border }]} />
                  </View>
                ) : 'n' in it && it.n ? (
                  <NoticeItem key={it.key} n={it.n} theme={theme} />
                ) : null,
              )}
              <QueuedMessages
                queue={queue}
                theme={theme}
                editingId={editingQueued}
                gettingReady={phase === 'loading'}
                onSendNow={sendQueuedNow}
                onEdit={editQueuedMessage}
                onRemove={removeQueued}
              />
              {status ? (
                <AppText
                  variant="bodySmall"
                  style={[styles.status, { color: theme.faint }]}
                  accessibilityLiveRegion="polite"
                >
                  {status}
                </AppText>
              ) : null}
            </ScrollView>
            {showJump ? (
              <Tappable
                feedback="dim"
                onPress={jumpToEnd}
                style={[styles.jump, { backgroundColor: theme.card, borderColor: theme.border }]}
                accessibilityRole="button"
                accessibilityLabel={t('Scroll to the latest message')}
              >
                <Icon name="down" size={22} color={theme.icon} />
              </Tappable>
            ) : null}
          </View>

          {attachment && !filePending ? (
            <AttachmentBar
              attachment={attachment}
              busy={phase !== 'idle'}
              onClose={closeAttachment}
              onSave={() =>
                void shareSheet(attachment).catch((e) => {
                  console.log(`[sheet] save failed: ${errorLabel(e)}`);
                  setStatus(t("Couldn't save the sheet."));
                })
              }
            />
          ) : screen ? (
            <>
              <ScreenGrabBar
                grab={screen}
                onSave={saveScreen}
                onClose={() => setScreen(null)}
                onRead={screen.shared ? undefined : () => void readScreen()}
                onCrop={
                  screen.shot && SidekickNative.photoEdit ? () => setCropping(true) : undefined
                }
              />
              {cropping && screen.shot ? (
                <ScreenCrop
                  shot={screen.shot}
                  onDone={(box) => void cropScreen(box)}
                  onClose={() => setCropping(false)}
                />
              ) : null}
            </>
          ) : null}

          {reading ? (
            <ReadAloudBar
              state={reading}
              onPause={() => reader.current?.pause()}
              onResume={() => reader.current?.resume()}
              onNext={() => reader.current?.next()}
              onBack={() => reader.current?.back()}
              onStop={() => reader.current?.stop()}
            />
          ) : null}

          {editingQueued ? (
            <View style={styles.editing}>
              <AppText variant="bodySmall" style={[styles.flex, { color: theme.faint }]}>
                {t('Editing a queued message: it waits until you send.')}
              </AppText>
              <TextButton
                title={t('Cancel')}
                onPress={() => {
                  setEditingQueued(null);
                  setQuestion('');
                  pump();
                }}
              />
            </View>
          ) : editing ? (
            <View style={styles.editing}>
              <AppText variant="bodySmall" style={[styles.flex, { color: theme.faint }]}>
                {t('Editing your last question: sending replaces it and its answer.')}
              </AppText>
              <TextButton
                title={t('Cancel')}
                onPress={() => {
                  setEditing(null);
                  setQuestion('');
                }}
              />
            </View>
          ) : null}

          {keepable ? (
            <View style={styles.editing}>
              <AppText variant="bodySmall" style={[styles.flex, { color: theme.faint }]}>
                {t('Shared to Sidekick. Keep it to ask about later?')}
              </AppText>
              <TextButton
                title="Remember this"
                onPress={() => {
                  const k = keepable;
                  setKeepable(null);
                  void saveCapture(k)
                    .then((r) => setStatus(savedReply(r).text))
                    .catch((e) => {
                      console.log(`[capture] share keep failed: ${errorLabel(e)}`);
                      setStatus(t("Couldn't keep that."));
                    });
                }}
              />
              <TextButton title="Not now" onPress={() => setKeepable(null)} />
            </View>
          ) : null}

          <ComposerAttachments chips={chips} onRemove={removeChip} />

          {voiceChat ? (
            <View style={styles.voiceBar} accessibilityLiveRegion="polite">
              <ListenOrb
                active={
                  !voiceMuted &&
                  voiceChatState({ busy: phase !== 'idle', speaking: speakingId !== null }) ===
                    'listening'
                }
                color={theme.danger}
              />
              <AppText variant="bodySmall" style={[styles.flex, { color: theme.text }]}>
                {voiceChatState({ busy: phase !== 'idle', speaking: speakingId !== null }) ===
                'speaking'
                  ? t('Voice chat: speaking')
                  : voiceChatState({ busy: phase !== 'idle', speaking: false }) === 'thinking'
                    ? t('Voice chat: thinking')
                    : voiceMuted
                      ? t('Voice chat: muted')
                      : t('Voice chat: listening')}
              </AppText>
              {voiceNative() ? (
                <TextButton
                  title={voiceMuted ? t('Unmute') : t('Mute')}
                  onPress={() => {
                    const next = !voiceMuted;
                    setVoiceMuted(next);
                    SidekickNative.voiceChatMute?.(next);
                    listenCue(next ? 'stop' : 'start');
                  }}
                />
              ) : null}
            </View>
          ) : null}

          <Composer
            theme={theme}
            value={question}
            onChange={editQuestion}
            onFieldFocus={stopEntryListening}
            placeholder={placeholder}
            onSend={() => {
              // A dictation being sent already takes the field with it.
              if (dictationSendingRef.current) return;
              haptic('tap');
              void ask();
            }}
            answering={phase === 'thinking' || phase === 'answering'}
            onStop={() => {
              haptic('tap');
              stop();
            }}
            micOn={holding}
            dictating={holding && mic.dictate}
            micSince={mic.since}
            micHint={mic.hint}
            onMicIn={micIn}
            onMicOut={micOut}
            onMicActivate={micActivate}
            onStopDictating={() => {
              haptic('tap');
              void holdEnd('keep');
            }}
            onCamera={() => void toggleCamera()}
            voiceChat={voiceChat}
            onVoiceChat={toggleVoiceChat}
            onAttach={attachFile}
            attached={chips.length > 0}
            large={handsFreeMode}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ForceScheme>
  );
}

const MEDIA = DARK_COLORS;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chat: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    gap: space.lg,
  },
  empty: { textAlign: 'center', marginTop: space.xxxl },
  editing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  status: { textAlign: 'center' },
  earlier: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.xl,
    paddingVertical: space.xs,
  },
  day: { textAlign: 'center', paddingVertical: space.sm },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  marked: { borderRadius: radius.lg },
  greeting: { alignItems: 'center', gap: space.sm, marginTop: space.xxxl },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.sm,
    marginTop: space.md,
  },
  chip: {
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  jump: {
    position: 'absolute',
    bottom: space.sm,
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: radius.full,
    padding: space.sm,
    elevation: 3,
  },
  // Shrinks (not overflows) when the keyboard takes space, so the composer stays above it.
  cameraBox: {
    height: '34%',
    flexShrink: 1,
    minHeight: 72,
    marginHorizontal: space.lg,
    marginTop: space.sm,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  cameraFull: { flex: 1, backgroundColor: MEDIA.media },
  voiceBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  voiceDot: { width: 10, height: 10, borderRadius: 5 },
  liveClose: { backgroundColor: MEDIA.mediaScrim, borderRadius: radius.full },
  liveBar: {
    position: 'absolute',
    top: space.sm,
    left: space.sm,
    right: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  liveToggle: {
    flexShrink: 1,
    backgroundColor: MEDIA.mediaScrim,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  liveText: { flexShrink: 1 },
  liveTitle: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: MEDIA.recording },
});
