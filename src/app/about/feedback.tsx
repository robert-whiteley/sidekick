import Constants from 'expo-constants';
import { useCallback, useState } from 'react';
import { Linking, Share } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Page } from '@/features/settings/Page';
import { Section } from '@/features/settings/ui';
import {
  deleteFeedback,
  type FeedbackItem,
  feedbackShareText,
  listFeedback,
} from '@/engine/feedback-store';
import { AppText, Button, ButtonRow, ListRow } from '@/ui';

/** The support address from app.json expo.extra.support.email (empty until one is set). */
function supportEmail(): string {
  const extra = Constants.expoConfig?.extra as { support?: { email?: string } } | undefined;
  return extra?.support?.email?.trim() ?? '';
}

/**
 * Feedback about the app that was said or typed in the chat (feedback-store.ts). It stays on the
 * phone: Share hands the text to the phone's share sheet, Email opens the mail app with a draft
 * to read first. Nothing is sent from here by itself.
 */
export default function YourFeedbackScreen() {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const load = useCallback(() => setItems(listFeedback()), []);
  useFocusEffect(load);
  const email = supportEmail();
  const text = feedbackShareText(items);
  return (
    <Page title="Your feedback">
      <AppText variant="bodySmall" tone="muted">
        What you told Sidekick about the app in the chat. It is kept on this phone only; nothing is
        sent unless you share it.
      </AppText>
      {items.length ? (
        <>
          <ButtonRow start>
            <Button title="Share" onPress={() => void Share.share({ message: text })} />
            {email ? (
              <Button
                title="Email to the makers"
                variant="text"
                onPress={() =>
                  void Linking.openURL(
                    `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Sidekick feedback')}&body=${encodeURIComponent(text)}`,
                  ).catch(() => {})
                }
              />
            ) : null}
          </ButtonRow>
          <Section title="Kept">
            {[...items].reverse().map((x) => (
              <ListRow
                key={x.id}
                title={x.text}
                supporting={new Date(x.at).toLocaleString()}
                trailing={
                  <Button
                    title="Delete"
                    variant="text"
                    danger
                    accessibilityLabel={`Delete this feedback: ${x.text}`}
                    onPress={() => {
                      deleteFeedback(x.id);
                      load();
                    }}
                  />
                }
              />
            ))}
          </Section>
        </>
      ) : (
        <AppText>
          Nothing yet. Tell Sidekick in the chat what works badly or what you would like, and it is
          kept here.
        </AppText>
      )}
    </Page>
  );
}
