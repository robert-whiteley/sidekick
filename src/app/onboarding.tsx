import { Explainer } from '@/features/onboarding/FirstRun';
import { Page } from '@/features/settings/Page';

/** "About Sidekick": the first-run explainer, from Settings. */
export default function About() {
  return (
    <Page title="About Sidekick">
      <Explainer />
    </Page>
  );
}
