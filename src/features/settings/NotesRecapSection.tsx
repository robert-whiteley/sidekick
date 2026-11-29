import { st } from './registry-text';
import { ChoiceRow, Section } from './ui';
import { useSettings } from './useSettings';

/** Settings → Assistant: live conversation notes. Recaps are asked for, over any time. */
export function NotesRecapSection() {
  const { s, set } = useSettings();
  return (
    <Section title="Notes and recaps">
      <ChoiceRow<'auto' | 'off'>
        {...st('conversation_notes')}
        options={[
          { value: 'auto', label: 'Automatic' },
          { value: 'off', label: 'Off' },
        ]}
        value={s.conversationNotes}
        recommended="auto"
        onChange={(v) => set({ conversationNotes: v })}
      />
    </Section>
  );
}
