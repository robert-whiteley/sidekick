import { useEffect, useState } from 'react';

import { askToDelete } from '@/engine/delete-plans';
import { configureListening, wakeLine } from '@/engine/listen';
import { onIphone } from '@/engine/platform-text';
import { currentRegion } from '@/engine/region';
import { getSettings, type Settings, updateSettings } from '@/engine/settings';
import { type ConsentChoice, lawRequiresConsent } from '@/memory/consent-region';
import { forgetOwnerVoice, ownerVoice } from '@/memory/store';
import { st } from './registry-text';
import { Button, Row, Section } from './ui';
import { AppText, PickerRow, TextField, useSaveOnBlur } from '@/ui';
import { t } from '@/i18n';

/** The phrase shown as an example in the field: said aloud as written, so not translated. */
const WAKE_EXAMPLE = 'Hey Sidekick';

const CONSENT_OPTIONS: { value: ConsentChoice; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

/** Automatic consent: what the recording law where the phone is says, as a status line. */
function consentNow(): string {
  const r = currentRegion();
  const where = r.country
    ? r.admin1 && r.country === 'US'
      ? `${r.admin1}, US`
      : r.country
    : 'unknown';
  return `Here (${where}): ${lawRequiresConsent(r) ? 'on' : 'off'}.`;
}

/**
 * part: 'assistant' = wake word and spoken answers; 'listening' = what is kept while listening;
 * 'privacy' = consent and instructions-only; 'all' = everything (one page).
 */
export function ListeningSection({
  part = 'all',
}: {
  part?: 'assistant' | 'listening' | 'privacy' | 'all';
}) {
  const show = (p: typeof part) => part === 'all' || part === p;
  const [s, setS] = useState<Settings>(getSettings());
  const [phrase, setPhrase] = useState(s.wakePhrase);
  const [msg, setMsg] = useState('');
  // Whether Sidekick has learned the owner's voice (null while it is being read).
  const [voiceKnown, setVoiceKnown] = useState<boolean | null>(null);
  const talking = show('assistant');
  useEffect(() => {
    if (!talking) return;
    ownerVoice()
      .then((v) => setVoiceKnown(v != null))
      .catch(() => setVoiceKnown(null));
  }, [talking]);

  const set = (patch: Partial<Settings>) => {
    setS(updateSettings(patch));
    configureListening();
  };

  const saveWake = () => {
    const p = phrase.trim();
    if (p === s.wakePhrase) return;
    if (!p) {
      setMsg(t('The wake word can\'t be empty. Keeping "{word}".', { word: s.wakePhrase }));
      return;
    }
    const r = wakeLine(p);
    if (r.phrase.toLowerCase() !== p.toLowerCase()) {
      // Shown where it is typed, and kept as typed so it can be corrected, not put back.
      setMsg(
        t('"{word}" can\'t be used as a wake word (unsupported letters). Keeping "{kept}".', {
          word: p,
          kept: s.wakePhrase,
        }),
      );
      return;
    }
    set({ wakePhrase: p });
    setMsg(t('Wake word set to "{word}".', { word: p }));
  };
  // Saved when the field is left or the keyboard closes, as well as on Enter.
  const saveOnBlur = useSaveOnBlur(saveWake);

  // iPhone: no background listening or wake word (ADR 0006). Push-to-talk only takes the
  // owner's own question, so consent and "Instructions only" have nothing to act on there.
  const iphone = onIphone();
  if (iphone && part === 'privacy') return null;
  const title =
    part === 'assistant'
      ? 'Talking to Sidekick'
      : part === 'privacy'
        ? 'Recording'
        : iphone
          ? 'Photos'
          : 'Listening';

  return (
    <Section title={title}>
      {show('assistant') && (
        <>
          {/* iPhone: no wake word (no background listening, ADR 0006); hold the mic instead. */}
          {!iphone && (
            <>
              <TextField
                label={st('wake_word').label}
                value={phrase}
                onChangeText={setPhrase}
                {...saveOnBlur}
                placeholder={WAKE_EXAMPLE}
                autoCapitalize="words"
              />
              <Button title="Save wake word" onPress={saveWake} />
              {msg ? (
                <AppText variant="bodySmall" tone="muted">
                  {msg}
                </AppText>
              ) : null}
            </>
          )}
          <Row
            {...st('speak_answers')}
            value={s.speakAnswers}
            onChange={(v) => set({ speakAnswers: v })}
          />
          <Row
            {...st('mic_stops_on_pause')}
            value={s.micStopsOnPause}
            onChange={(v) => set({ micStopsOnPause: v })}
          />
          <Row
            {...st('task_notify')}
            value={s.taskNotify}
            onChange={(v) => set({ taskNotify: v })}
          />
          <Button
            title={st('forget_my_voice').label}
            danger
            disabled={!voiceKnown}
            onPress={() =>
              void askToDelete({ kind: 'ownerVoice' }, async () => {
                await forgetOwnerVoice();
                setVoiceKnown(false);
              })
            }
          />
          <AppText variant="bodySmall" tone="muted">
            {voiceKnown === false
              ? t(
                  'Sidekick doesn’t know your voice yet; it learns it from your next spoken questions.',
                )
              : st('forget_my_voice').hint}
          </AppText>
        </>
      )}
      {show('listening') && !iphone && (
        <>
          <Row
            {...st('remember_conversations')}
            value={s.recordConversations}
            onChange={(v) => set({ recordConversations: v })}
          />
          <Row
            {...st('show_conversation')}
            value={s.showConversation}
            onChange={(v) => setS(updateSettings({ showConversation: v }))}
          />
        </>
      )}
      {show('listening') && (
        <>
          <Row
            {...st('remember_photos')}
            value={s.rememberPhotos}
            onChange={(v) => set({ rememberPhotos: v })}
          />
          <Row
            {...st('save_photos_to_gallery')}
            value={s.savePhotosToGallery}
            onChange={(v) => set({ savePhotosToGallery: v })}
          />
        </>
      )}
      {show('privacy') && !iphone && (
        <>
          <Row
            {...st('instructions_only')}
            value={s.instructionsOnly}
            onChange={(v) => set({ instructionsOnly: v })}
          />
          <PickerRow
            {...st('consent_mode')}
            options={CONSENT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            value={s.consent}
            onChange={(v) => set({ consent: v })}
          />
          {s.consent === 'auto' ? (
            <AppText variant="bodySmall" tone="muted">
              {consentNow()}
            </AppText>
          ) : null}
        </>
      )}
    </Section>
  );
}
