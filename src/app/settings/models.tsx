import { useEffect, useState } from 'react';

import SidekickNative from '../../../modules/sidekick-native';
import { AppText, OptionItem, Section } from '@/ui';
import { Page } from '@/features/settings/Page';
import { st as row } from '@/features/settings/registry-text';
import {
  availableModels,
  bytesFor,
  catalogModel,
  type ChatChoice,
  formatGB,
  recommendedModel,
  speedNote,
  type UpdatePolicy,
} from '@/engine/model-catalog';
import {
  activeChat,
  chatChoice,
  onUpdateState,
  setChatChoice,
  updateState,
  type UpdateState,
} from '@/engine/model-updates';
import { getSettings, updateSettings } from '@/engine/settings';
import { t } from '@/i18n';

const POLICIES: { id: UpdatePolicy; label: string }[] = [
  { id: 'auto', label: 'Automatic (Recommended)' },
  { id: 'ask', label: 'Ask me first' },
  { id: 'off', label: 'Off' },
];

function stateLine(s: UpdateState): string | null {
  switch (s.phase) {
    case 'downloading':
      return `Downloading ${catalogModel(s.target).label}: ${Math.floor(s.fraction * 100)}%`;
    case 'waiting':
      return `${catalogModel(s.target).label} is available. ${s.why}.`;
    case 'off':
      return `${catalogModel(s.target).label} is available (updates are off).`;
    case 'switching':
      return `${catalogModel(s.target).label} is ready; it takes over next time Sidekick starts.`;
    case 'failed':
      return `Couldn't download ${catalogModel(s.target).label}: ${s.error}`;
    default:
      return null;
  }
}

/** Settings → Assistant → Model: Recommended by default; alternatives with size and speed. */
export default function ModelsScreen() {
  const d = SidekickNative.getDeviceInfo();
  const [choice, setChoice] = useState<ChatChoice>(chatChoice);
  const [policy, setPolicy] = useState<UpdatePolicy>(getSettings().modelUpdates ?? 'auto');
  const [st, setSt] = useState<UpdateState>(updateState);
  useEffect(() => onUpdateState(setSt), []);
  const active = activeChat().id;
  const rec = recommendedModel(d);
  const tps = getSettings().measuredTokPerSec ?? null;

  const pick = (c: ChatChoice) => {
    setChoice(c);
    setChatChoice(c);
  };

  const line = stateLine(st);
  return (
    <Page title="Model">
      <AppText variant="bodySmall" tone="muted">
        {row('ai_model').hint}
      </AppText>
      {line ? <AppText tone="primary">{line}</AppText> : null}
      <Section title="Recommended">
        <Option
          title={t('Recommended for this phone: {model}', { model: catalogModel(rec).label })}
          on={choice === 'recommended'}
          onPress={() => pick('recommended')}
        />
      </Section>
      <Section title="Choose a model">
        {availableModels(d).map((m) => (
          <Option
            key={m.id}
            title={`${m.label}${m.id === active ? ' · in use' : ''}`}
            hint={`${m.summary} ${formatGB(bytesFor(m.id, d.soc))}. ${speedNote(m.id, tps)}.`}
            on={choice === m.id}
            onPress={() => pick(m.id)}
          />
        ))}
      </Section>
      <Section title={row('better_models').label}>
        <AppText variant="bodySmall" tone="muted">
          {row('better_models').hint}
        </AppText>
        {POLICIES.map((p) => (
          <Option
            key={p.id}
            title={p.label}
            on={policy === p.id}
            onPress={() => {
              setPolicy(p.id);
              updateSettings({ modelUpdates: p.id });
            }}
          />
        ))}
      </Section>
    </Page>
  );
}

function Option(p: { title: string; hint?: string; on: boolean; onPress: () => void }) {
  return <OptionItem label={p.title} supporting={p.hint} selected={p.on} onPress={p.onPress} />;
}
