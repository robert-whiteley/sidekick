import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { t } from '@/i18n';
import SidekickNative from '../../../modules/sidekick-native';
import { type LiveLine, liveTranscript, ORPHAN_WAIT_MS } from '@/engine/live-transcript';
import { captionsOn } from '@/engine/captions-state';
import { configureListening } from '@/engine/listen';
import { LISTEN_SWITCH_HINTS } from './listen-intro';
import { getSettings, onSettingsChange, updateSettings } from '@/engine/settings';
import { labelFor, type PersonRef } from '@/memory/people-logic';
import { isUnsavedId } from '@/memory/unsaved-voices';
import { inferNamesIfIdle } from '@/engine/name-inference';
import { ingestJournal, listSpeakers, nameSpeaker, unsavedPeople } from '@/memory/store';
import { AppText, makeStyles, radius, space, Tappable, TextButton, TextField, Toggle } from '@/ui';
import { errorLabel } from '@/engine/log';
import { useScrollCap } from '@/ui/input-height';
import { conversationRows, nextTickIn } from './conversation-times-logic';

/** From this text size up, a group's time sits on its own row so the words keep their width. */
const STACK_TIME_SCALE = 1.3;

/** 12- or 24-hour as the phone is set; undefined (the language's own habit) if unknown. */
function phoneHour12(): boolean | undefined {
  try {
    const h24 = SidekickNative.uses24HourClock?.();
    return h24 == null ? undefined : !h24;
  } catch {
    return undefined;
  }
}

/**
 * "Now" for the relative times ("2 min ago"). It moves only while the panel is on screen and the
 * app is in front, at most once a minute and only while a line still reads as "N min ago"; it
 * also catches up when new lines arrive or the panel comes back into view. No timer otherwise.
 */
function useNow(lines: LiveLine[], awake: boolean): { now: number; hour12?: boolean } {
  const [clock, setClock] = useState(() => ({ now: Date.now(), hour12: phoneHour12() }));
  useEffect(() => {
    if (!awake) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- catch up on lines or wake
    setClock({ now: Date.now(), hour12: phoneHour12() });
  }, [lines, awake]);
  const { now } = clock;
  useEffect(() => {
    const wait = awake ? nextTickIn(lines, now) : null;
    if (wait == null) return;
    const t = setTimeout(() => setClock((c) => ({ ...c, now: Date.now() })), wait);
    return () => clearTimeout(t);
  }, [lines, awake, now]);
  return clock;
}

/** Whether the app is in front (the screen is on and Sidekick is showing). */
function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

type People = Map<number, PersonRef & { nameAuto: boolean }>;

async function loadPeople(): Promise<People> {
  // Voices that haven't agreed (consent mode) are in memory only, with a label for this screen.
  const unsaved = unsavedPeople().map((p) => ({ ...p, nameAuto: false }));
  return new Map([...(await listSpeakers()), ...unsaved].map((p) => [p.id, p]));
}

/**
 * While listening: each phrase as soon as it is transcribed, labelled with who said it. Lines from
 * voices that haven't agreed (consent mode) are greyed and marked "not saved": they are shown
 * because they are on screen only, never stored. Tap a name to rename that person everywhere.
 * It sits fixed at the top of the chat screen, under the header (AskScreen); the two switches
 * above it each say what they do.
 */
export function LiveConversation({
  listening,
  compact = false,
  visible = true,
}: {
  listening: boolean;
  /** The camera is open above it: fewer lines show, so the chat keeps its room. */
  compact?: boolean;
  /** The chat screen is the one in view (not under Settings): relative times only move then. */
  visible?: boolean;
}) {
  const st = useStyles();
  const [lines, setLines] = useState<LiveLine[]>(liveTranscript.all);
  const [people, setPeople] = useState<People>(new Map());
  const [show, setShow] = useState(getSettings().showConversation);
  const [commandsOnly, setCommandsOnly] = useState(getSettings().instructionsOnly);
  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const appActive = useAppActive();
  const { now, hour12 } = useNow(lines, listening && show && visible && appActive);
  const rows = useMemo(() => conversationRows(lines, now, hour12), [lines, now, hour12]);
  const stackTime = useWindowDimensions().fontScale >= STACK_TIME_SCALE;
  // The same number of lines at any font size, a smaller share of the screen with the camera open.
  const full = useScrollCap(150, 0.3);
  const small = useScrollCap(64, 0.15);
  const cap = compact ? small : full;

  useEffect(
    () =>
      onSettingsChange((s) => {
        setShow(s.showConversation);
        setCommandsOnly(s.instructionsOnly);
      }),
    [],
  );

  useEffect(() => {
    const unsub = liveTranscript.subscribe((l) => {
      setLines(l);
      loadPeople()
        .then(setPeople)
        .catch(() => {});
    });
    // Each transcribed phrase: move it into memory now (assigns the voice), so it shows at once.
    const sub = SidekickNative.addListener('onTranscript', (e) => {
      // Heard for the captions screen with Listen off: shown there only, not in this panel.
      if (captionsOn() && !SidekickNative.listenActive()) return;
      void ingestJournal()
        // Who is who, worked out live from what has just been said.
        .then(() => inferNamesIfIdle())
        .catch((err) => console.log(`[live] ingest failed: ${errorLabel(err)}`))
        .finally(() => {
          // Not journaled (e.g. "Remember conversations" off): show it, with no voice, not saved.
          setTimeout(() => {
            if (!liveTranscript.has(e.at))
              liveTranscript.put({
                at: e.at,
                text: e.text,
                speakerId: null,
                isOwner: e.kind === 'question',
                saved: false,
              });
          }, ORPHAN_WAIT_MS);
        });
    });
    return () => {
      unsub();
      sub.remove();
    };
  }, []);

  // Listen off: the panel goes (its lines stayed on screen after Listen was turned off, 1.0.3).
  if (!listening) return null;
  const setShowing = (v: boolean) => updateSettings({ showConversation: v });
  const setInstructionsOnly = (v: boolean) => {
    updateSettings({ instructionsOnly: v });
    configureListening();
  };
  // Two separate switches: what is heard (instructions only) vs what is shown (conversation).
  const modes = (
    <View style={local.modes}>
      <MiniSwitch
        label="Instructions only"
        hint={LISTEN_SWITCH_HINTS.instructionsOnly}
        value={commandsOnly}
        onChange={setInstructionsOnly}
      />
      <MiniSwitch
        label="Show conversation"
        hint={LISTEN_SWITCH_HINTS.showConversation}
        value={show}
        onChange={setShowing}
      />
    </View>
  );

  if (!show) return modes;

  const saveName = async () => {
    if (!renaming) return;
    await nameSpeaker(renaming.id, renaming.name);
    setRenaming(null);
    setPeople(await loadPeople());
  };

  return (
    <View style={local.shrink}>
      {modes}
      <View style={[st.box, local.shrink]}>
        {commandsOnly && (
          <AppText variant="caption" tone="muted">
            {t(
              'Instructions only: nothing around you is transcribed; say “Sidekick …” or hold the mic.',
            )}
          </AppText>
        )}
        {renaming && (
          <View style={local.renameRow}>
            <TextField
              containerStyle={local.flex}
              value={renaming.name}
              onChangeText={(name) => setRenaming({ ...renaming, name })}
              onSubmitEditing={() => void saveName()}
              placeholder={t('Name')}
              accessibilityLabel={t('Name')}
              autoFocus
            />
            <TextButton title={t('Save')} onPress={() => void saveName()} />
            <TextButton title={t('Cancel')} onPress={() => setRenaming(null)} />
          </View>
        )}
        <ScrollView
          ref={scroll}
          style={[local.scroll, { maxHeight: cap }]}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        >
          {lines.length === 0 && !commandsOnly && (
            <AppText variant="caption" tone="muted">
              {t('Nothing heard yet.')}
            </AppText>
          )}
          {rows.map((row) => {
            if (row.kind === 'day')
              return (
                <AppText
                  key={row.key}
                  variant="caption"
                  tone="muted"
                  style={local.day}
                  accessibilityRole="header"
                >
                  {row.label}
                </AppText>
              );
            if (row.kind === 'break')
              return (
                <View key={row.key} style={local.divider} accessible accessibilityLabel={row.a11y}>
                  <View style={st.rule} />
                  <AppText variant="caption" tone="muted" style={local.dividerText}>
                    {row.label}
                  </AppText>
                  <View style={st.rule} />
                </View>
              );
            const l = row.line;
            const p = l.speakerId != null ? people.get(l.speakerId) : undefined;
            const label = l.isOwner ? t('You') : speakerShown(labelFor(l.speakerId, people));
            // An unsaved voice (no consent yet) has nothing stored to rename.
            const canRename = !l.isOwner && p && !p.isOwner && !isUnsavedId(p.id);
            const notSaved = l.saved ? '' : `, ${t('not saved')}`;
            // The group's time is for the eye; TalkBack hears every line's own time in its label.
            const time = row.time ? (
              <AppText
                variant="caption"
                tone="faint"
                style={stackTime ? undefined : local.time}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                {row.time}
              </AppText>
            ) : null;
            return (
              <View key={row.key} style={row.time ? local.groupStart : undefined}>
                {stackTime && time}
                <View style={local.line}>
                  <Tappable
                    feedback="dim"
                    hitSlop={4}
                    disabled={!canRename}
                    onPress={() => p && setRenaming({ id: p.id, name: p.name ?? '' })}
                    accessibilityRole={canRename ? 'button' : undefined}
                    accessibilityLabel={canRename ? t('Rename {name}', { name: label }) : undefined}
                    // Not a button: the line's own label below already says who.
                    accessibilityElementsHidden={!canRename}
                    importantForAccessibility={canRename ? 'auto' : 'no-hide-descendants'}
                  >
                    <AppText variant="label" tone={l.saved ? 'primary' : 'faint'}>
                      {label}
                      {p?.nameAuto ? ` ${t('(auto)')}` : ''}
                    </AppText>
                  </Tappable>
                  <AppText
                    variant="bodySmall"
                    tone={l.saved ? 'default' : 'faint'}
                    style={local.text}
                    accessibilityLabel={
                      t('{who}, {when}: {text}', { who: label, when: row.spoken, text: l.text }) +
                      notSaved
                    }
                  >
                    {l.text}
                    {!l.saved ? `  · ${t('not saved')}` : ''}
                  </AppText>
                  {!stackTime && time}
                </View>
              </View>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

/** A compact labelled switch for the two live modes above the transcript, with what it does. */
/** A saved speaker label in the app's language: "Someone", "You", "Person 3" (a name is kept as it is). */
function speakerShown(label: string): string {
  if (label === 'Someone') return t('Someone');
  const n = /^Person (\d+)$/.exec(label);
  return n ? t('Person {n}', { n: n[1] }) : label;
}

function MiniSwitch(props: {
  label: string;
  hint: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={local.mini}>
      <View style={local.miniText}>
        <AppText variant="bodySmall">{t(props.label)}</AppText>
        <AppText variant="caption" tone="muted">
          {t(props.hint)}
        </AppText>
      </View>
      <Toggle
        value={props.value}
        onChange={props.onChange}
        accessibilityLabel={props.label}
        accessibilityHint={props.hint}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  box: {
    marginHorizontal: space.lg,
    marginTop: space.sm,
    padding: space.sm,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
  // The hairlines either side of a conversation divider.
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.border },
}));

const local = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexShrink: 1, marginTop: space.xs },
  shrink: { flexShrink: 1, minHeight: 0 },
  line: { flexDirection: 'row', gap: space.sm, paddingVertical: space.xxs },
  text: { flexShrink: 1, flexGrow: 1 },
  time: { flexShrink: 0, marginStart: 'auto', paddingTop: 2 },
  groupStart: { marginTop: space.xs },
  day: { textAlign: 'center', marginTop: space.sm, marginBottom: space.xxs },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.sm,
    marginBottom: space.xxs,
  },
  dividerText: { flexShrink: 1, textAlign: 'center' },
  modes: {
    flexDirection: 'row',
    columnGap: space.lg,
    marginHorizontal: space.lg,
    marginTop: space.sm,
  },
  // Two equal columns: the label with its hint under it, then the switch.
  mini: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  miniText: { flex: 1 },
  renameRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center', marginTop: space.xs },
});
