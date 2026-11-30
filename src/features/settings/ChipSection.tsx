import { useState } from 'react';

import { resetBackendChoice, savedBackend, unloadLlm } from '@/engine/llm';
import { st } from './registry-text';
import { Button, Section } from './ui';
import { AppText } from '@/ui';

export function ChipSection() {
  const [backend, setBackend] = useState(savedBackend());
  return (
    <Section title="Speed">
      <AppText variant="bodySmall" tone="muted">
        {backend ? st('measure_ai_chip').hint : 'Each chip is timed on your next question.'}
      </AppText>
      <Button
        title={st('measure_ai_chip').label}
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
