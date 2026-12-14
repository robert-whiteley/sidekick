import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { ActivitySection } from '@/features/memory/ActivitySection';
import { InboxSection } from '@/features/memory/InboxSection';
import { NotesSection } from '@/features/memory/NotesSection';
import { SavedSection } from '@/features/memory/SavedSection';
import { TimelineSection } from '@/features/memory/TimelineSection';
import { type Fact, FactsSection } from '@/features/settings/FactsSection';
import { FollowupsSection } from '@/features/settings/FollowupsSection';
import { Page } from '@/features/settings/Page';
import { PeopleSection, type Person } from '@/features/settings/PeopleSection';
import { pageText } from '@/features/settings/registry-text';
import { NavRow, Section } from '@/features/settings/ui';
import { listSpeakers, type Moment, recentMoments, savedFacts } from '@/memory/store';
import { Tabs } from '@/ui';
import { errorLabel } from '@/engine/log';

const TABS = [
  { id: 'you', label: 'You' },
  { id: 'people', label: 'People' },
  { id: 'todos', label: 'To-dos' },
  { id: 'inbox', label: 'Remember' },
  { id: 'notes', label: 'Notes' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'did', label: 'Activity' },
  { id: 'saved', label: 'Saved' },
  { id: 'storage', label: 'Storage' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const PAGE = 50;

/** Everything Sidekick remembers: open with ?tab=people etc. */
export default function MemoryScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(
    TABS.some((t) => t.id === params.tab) ? (params.tab as Tab) : 'you',
  );
  // A link to another tab while this page is already open (the same screen is reused).
  const [linked, setLinked] = useState(params.tab);
  if (linked !== params.tab) {
    setLinked(params.tab);
    if (TABS.some((t) => t.id === params.tab)) setTab(params.tab as Tab);
  }
  const [people, setPeople] = useState<Person[]>([]);
  const [facts, setFacts] = useState<Fact[]>([]);
  const [moments, setMoments] = useState<Moment[]>([]);
  const [limit, setLimit] = useState(PAGE);
  const [hasMore, setHasMore] = useState(false);

  const reload = useCallback(async () => {
    try {
      const [p, f, m] = await Promise.all([listSpeakers(), savedFacts(), recentMoments(limit + 1)]);
      setPeople(p);
      setFacts(f);
      setHasMore(m.length > limit);
      setMoments(m.slice(0, limit));
    } catch (e) {
      console.log(`[memory] unavailable: ${errorLabel(e)}`);
    }
  }, [limit]);

  // Reload whenever the screen is shown again (e.g. back from a person's page).
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  const changed = () => void reload();

  return (
    <Page title="Memory">
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'you' && <FactsSection facts={facts} onChanged={changed} />}
      {tab === 'people' && <PeopleSection people={people} onChanged={changed} />}
      {tab === 'todos' && <FollowupsSection part="list" />}
      {tab === 'inbox' && <InboxSection />}
      {tab === 'notes' && <NotesSection />}
      {tab === 'timeline' && (
        <TimelineSection
          moments={moments}
          hasMore={hasMore}
          onMore={() => setLimit((l) => l + PAGE)}
          onChanged={changed}
        />
      )}
      {tab === 'did' && <ActivitySection />}
      {tab === 'saved' && <SavedSection moments={moments} />}
      {tab === 'storage' && (
        <Section title="Storage">
          <NavRow {...pageText('storage')} href="/storage" />
          <NavRow {...pageText('privacy')} href="/settings/privacy" />
        </Section>
      )}
    </Page>
  );
}
