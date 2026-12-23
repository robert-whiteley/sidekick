/**
 * A sentence that tells the person to tap a button names one that is there: the drafts' cards, the
 * contact cards, and every line of the app in its nine languages.
 */
import { draftSummary } from '@/engine/actions';
import { draftButton } from '@/engine/draft-button';
import { TRANSLATED } from '@/i18n/language-logic';
import type { Draft } from '@/integrations/types';
import { deleteCard, saveCard } from '@/integrations/contact-edit-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('../src/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../src/engine/settings', () => ({ getSettings: () => ({}), updateSettings: () => {} }));
jest.mock('../src/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('../src/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
jest.mock('../src/memory/outbox', () => ({}));
jest.mock('../src/memory/sources', () => ({}));

/* eslint-disable @typescript-eslint/no-require-imports */
const LOCALES = Object.fromEntries(
  TRANSLATED.map((l) => [
    l,
    (require(`@/i18n/locales/${l}`) as { default: Record<string, string> }).default,
  ]),
);
/* eslint-enable @typescript-eslint/no-require-imports */

const base = { id: 'd', integration: 'x', status: 'draft', at: 0, title: '' };
const event = { title: 'Vet', start: 0, end: 1, allDay: false, location: '' };
const DRAFTS = [
  { ...base, kind: 'event', fields: event },
  { ...base, kind: 'event', fields: { ...event, eventId: '7' } },
  { ...base, kind: 'message', fields: { name: 'Bo', to: '1', text: 'hi', app: 'sms' } },
  { ...base, kind: 'email', fields: { name: 'Bo', to: 'b@example.org', subject: '', body: 'hi' } },
  { ...base, kind: 'call', fields: { name: 'Bo', to: '1' } },
  { ...base, kind: 'lens', fields: { photo: '/p.jpg' } },
] as unknown as Draft[];

it.each(DRAFTS.map((d, i) => [i, d] as const))(
  'draft %i: its sentence names its button',
  (_, d) => {
    const text = draftSummary(d, 'ask');
    const tapped = /\bTap ([A-Z][a-z]+)/.exec(text)?.[1];
    expect(draftButton(d).startsWith(tapped ?? '-')).toBe(true);
    for (const mode of ['countdown', 'instant'] as const)
      if (d.kind === 'event' && d.fields.eventId)
        expect(draftSummary(d, mode)).not.toMatch(/\badd/i);
  },
);

it('contact cards: the sentence names the button', () => {
  const c = { id: '1', name: 'Bo', phones: [], emails: [] } as never;
  const n = { name: 'Bo', phone: '1', email: '', address: '', birthday: null };
  for (const x of [saveCard(n), deleteCard(c)]) expect(x.say).toContain(`Tap ${x.button} `);
});

it('every line that says to tap a button says the button’s own words, in every language', () => {
  const wrong: string[] = [];
  let seen = 0;
  for (const [lang, words] of Object.entries(LOCALES))
    for (const [en, said] of Object.entries(words)) {
      if (typeof said !== 'string') continue;
      // The longest run of words after "tap" that is itself a line of the app: the button.
      for (const m of en.matchAll(/\b[Tt]ap ([“"]?[A-Z][^.,;:()”"]*)/g)) {
        const run = m[1].replace(/^[“"]/, '').split(' ');
        let label = '';
        for (let n = run.length; n > 0 && !label; n--) {
          const w = run.slice(0, n).join(' ');
          if (w in words) label = w;
        }
        if (!label) continue;
        seen += 1;
        const button = words[label];
        if (!said.toLowerCase().includes(button.toLowerCase()))
          wrong.push(`${lang}: “${button}” is not in “${said}”`);
      }
    }
  expect(seen).toBeGreaterThan(20);
  expect(wrong).toEqual([]);
});
