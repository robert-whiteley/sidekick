/**
 * "Forget my test locker code" (remember tool, do: forget): the saved facts it means, picked by
 * the model from the real list and checked in code against the words said, are removed only
 * after a confirmation card that says exactly what and how many. A plain answer once said it had
 * forgotten while nothing was removed (phone, vc13).
 */
import {
  forgetAsk,
  forgetCard,
  forgottenLine,
  noteForgotten,
  nothingToForget,
} from '@/integrations/forget-logic';
import { screenLink } from '@/integrations/open-item';
import { namesItem, sharesThing } from '@/integrations/reminders-logic';
import type { PlannedAction } from '@/integrations/types';
import { deleteFact, savedFacts } from '@/memory/store';

import { record } from './activity';
import { continueAfter } from './continue-request';
import { pickFromList, type Ask } from './data-answer';
import { errorLabel } from './log';
import { notices } from './notices';

const LINK = screenLink('Open memory', '/memory');

export async function forgetTool(what: string, question: string, ask: Ask): Promise<PlannedAction> {
  const thing = what.trim() || question.trim();
  const facts = (await savedFacts()).filter((f) => f.status === 'saved');
  if (!facts.length) return { kind: 'reply', text: nothingToForget(thing), links: [LINK] };
  const picked = await pickFromList(
    ask,
    question,
    'Facts the user asked me to remember',
    facts.map((f) => f.text),
  );
  let chosen = (picked ?? []).map((i) => facts[i]);
  // The model's pick stands when it shares at least half of the words that name the thing
  // (sharesThing): "the test locker code I told you" for "My test locker code is 2468". Checked
  // by namesItem alone (every word said in the fact, or every word of the fact said), that pick
  // was dropped and the reply said no such fact was saved (phone, vc18). A pick that shares too
  // little (the bike lock for "my test locker code") is not taken: a fact the words name is taken
  // instead, and none: said plainly. The card says what goes before anything is removed.
  if (namesItem(thing, '') !== null) {
    const names = (f: { text: string }) => namesItem(thing, f.text) === true;
    const picks = chosen.filter((f) => names(f) || sharesThing(thing, f.text));
    chosen = picks.length ? picks : facts.filter(names);
  }
  if (!chosen.length) return { kind: 'reply', text: nothingToForget(thing), links: [LINK] };
  const texts = chosen.map((f) => f.text);
  const card = forgetCard(texts);
  continueAfter({
    key: 'forget-facts',
    text: card.card,
    label: card.button,
    approval: true,
    noRerun: true,
    byVoice: true,
    run: async () => {
      let n = 0;
      let failed = 0;
      for (const f of chosen) {
        try {
          await deleteFact(f.id);
          n++;
        } catch (e) {
          failed++;
          console.log(`[memory] forget failed: ${errorLabel(e)}`);
        }
      }
      const text = forgottenLine(n, failed);
      // The next answers are told that something is gone (never what): asked about it again,
      // "I don't have that saved", not "I have no access to your information".
      if (n) noteForgotten(Date.now());
      record({
        tool: 'remember',
        kind: 'note',
        app: 'Sidekick',
        // Never the fact itself: the record of what was done must not keep what was forgotten.
        item: `${texts.length} saved fact${texts.length === 1 ? '' : 's'}`,
        open: null,
        status: n ? 'done' : 'failed',
        note: text,
        by: 'sidekick',
      });
      notices.post({ key: `facts-forgotten:${Date.now()}`, kind: 'info', text });
      return true;
    },
  });
  return { kind: 'reply', text: forgetAsk(texts), links: [LINK] };
}
