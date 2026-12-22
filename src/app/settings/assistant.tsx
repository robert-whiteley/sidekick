import { EntryPointsSection } from '@/features/settings/EntryPointsSection';
import { FollowupsSection } from '@/features/settings/FollowupsSection';
import { NotesRecapSection } from '@/features/settings/NotesRecapSection';
import { ListeningSection } from '@/features/settings/ListeningSection';
import { WorkHoursSection } from '@/features/settings/WorkHoursSection';
import { phoneCanAnswerByVoice, requestCallVoice } from '@/engine/call-voice';
import { applySpeechModel } from '@/engine/language';
import { Page } from '@/features/settings/Page';
import { pageText, st } from '@/features/settings/registry-text';
import { ChoiceRow, NavRow, Row, Section } from '@/features/settings/ui';
import { useSettings } from '@/features/settings/useSettings';
import type { HandsFreeMode } from '@/engine/hands-free-logic';
import { onIphone } from '@/engine/platform-text';
import type { ReadBackMode } from '@/engine/readback-logic';
import type { SmartDefault } from '@/engine/settings';
import { MAX_RATE, MIN_RATE } from '@/engine/quick-commands-logic';
import { phoneLocale } from '@/i18n';
import { type Lang, LANGUAGES, languageOfLocale } from '@/i18n/language-logic';
import { SliderRow } from '@/ui';

export default function AssistantSettings() {
  const { s, rec, set } = useSettings();
  // iPhone (ADR 0006): no background listening, so no languages heard around you, live
  // conversation notes or Natural voice; Apple's speech recogniser hears the question.
  const iphone = onIphone();
  return (
    <Page title="Assistant">
      <Section title="Languages">
        <ChoiceRow<Lang>
          {...st('app_language')}
          options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))}
          value={s.appLanguage === 'auto' ? null : s.appLanguage}
          recommended={languageOfLocale(phoneLocale())}
          onChange={(v) => set({ appLanguage: v ?? 'auto' })}
        />
        {iphone ? null : (
          <Row
            {...st('understand_other_languages')}
            value={s.understandOtherLanguages}
            onChange={(v) => {
              set({ understandOtherLanguages: v });
              applySpeechModel();
            }}
          />
        )}
      </Section>
      <Section title="Voice">
        {!iphone && (
          <ChoiceRow
            {...st('voice')}
            options={[
              { value: 'pocket', label: 'Natural voice' },
              { value: 'system', label: "Phone's voice" },
            ]}
            value={s.voiceChoice === 'auto' ? null : s.voiceChoice}
            recommended={rec.voice}
            onChange={(v) => set({ voiceChoice: v ?? 'auto' })}
          />
        )}
        <SliderRow
          {...st('speech_speed')}
          min={MIN_RATE}
          max={MAX_RATE}
          step={0.05}
          value={s.speechRate}
          recommended={1}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => set({ speechRate: v === null || v === 1 ? null : v })}
        />
      </Section>
      <Section title="Hands-free">
        <ChoiceRow<ReadBackMode>
          {...st('read_back')}
          options={[
            { value: 'voice', label: 'When I speak' },
            { value: 'always', label: 'Always' },
            { value: 'off', label: 'Off' },
          ]}
          value={s.readBack}
          recommended="voice"
          onChange={(v) => set({ readBack: v })}
        />
        <ChoiceRow<HandsFreeMode>
          {...st('driving_walking_mode')}
          options={[
            { value: 'auto', label: 'Automatic' },
            { value: 'on', label: 'Always on' },
            { value: 'off', label: 'Off' },
          ]}
          value={s.handsFree}
          recommended="auto"
          onChange={(v) => set({ handsFree: v })}
        />
        {phoneCanAnswerByVoice() ? (
          <ChoiceRow<'on' | 'off'>
            {...st('answer_calls_by_voice')}
            options={[
              { value: 'on', label: 'On' },
              { value: 'off', label: 'Off' },
            ]}
            value={s.answerCallsByVoice ? 'on' : 'off'}
            recommended="off"
            onChange={(v) => {
              if (v !== 'on') return set({ answerCallsByVoice: false });
              // Android's phone permission is asked here, then the switch goes on.
              void requestCallVoice().then((ok) => set({ answerCallsByVoice: ok }));
            }}
          />
        ) : null}
        <ChoiceRow<'on' | 'off'>
          {...st('vibrate')}
          options={[
            { value: 'on', label: 'On' },
            { value: 'off', label: 'Off' },
          ]}
          value={s.haptics == null ? null : s.haptics ? 'on' : 'off'}
          recommended="on"
          onChange={(v) => set({ haptics: v == null ? null : v === 'on' })}
        />
      </Section>
      <Section title="Model">
        <NavRow {...st('ai_model')} href="/settings/models" />
        <NavRow {...pageText('pictures')} href="/settings/pictures" />
        <NavRow {...pageText('languagePacks')} href="/settings/language-packs" />
        <NavRow {...pageText('knowledgePacks')} href="/settings/knowledge-packs" />
        <ChoiceRow<SmartDefault>
          {...st('better_models')}
          options={[
            { value: 'auto', label: 'Automatic' },
            { value: 'ask', label: 'Ask me first' },
            { value: 'off', label: 'Off' },
          ]}
          value={s.modelUpdates === 'auto' ? null : s.modelUpdates}
          recommended="auto"
          onChange={(v) => set({ modelUpdates: v ?? 'auto' })}
        />
      </Section>
      <ListeningSection part="assistant" />
      <FollowupsSection part="settings" />
      <WorkHoursSection />
      {iphone ? null : <NotesRecapSection />}
      <EntryPointsSection />
    </Page>
  );
}
