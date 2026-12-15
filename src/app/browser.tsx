import { useLocalSearchParams } from 'expo-router';

import { BrowserScreen } from '@/features/browser/BrowserScreen';

/** The in-app browser: opened with search words (q), the question asked in the chat, or an address. */
export default function BrowserRoute() {
  const p = useLocalSearchParams<{ url?: string; q?: string; question?: string }>();
  return <BrowserScreen url={p.url} query={p.q} question={p.question} />;
}
