import { useState } from 'react';

import { resetBackendChoice, savedBackend, unloadLlm } from '@/engine/llm';
import { Button, Section } from './ui';
import { AppText } from '@/ui';

export function ChipSection() {
  const [backend, setBackend] = useState(savedBackend());
  return (
    <Section title="Speed">
      <AppText variant="bodySmall" tone="muted">
        {backend
          ? 'Sidekick tried each of this phone’s processors once and uses the fastest one. If answers have become slow, for example after a phone update, let it check again.'
          : 'Sidekick will try each of this phone’s processors on your next question and keep the fastest one.'}
      </AppText>
      <Button
        title="Check again on my next question"
        disabled={!backend}
        onPress={async () => {
          resetBackendChoice();
          await unloadLlm();
          setBackend(null);
        }}
      />
    </Section>
  );
}
