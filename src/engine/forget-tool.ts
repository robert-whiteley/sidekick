/**
 * "Forget my test locker code" (remember tool, forget: true): the saved facts it means, picked by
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
import { namesItem } from '@/integrations/reminders-logic';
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
  // The words said must name the fact (or nearly); a fact the model missed that they name is
  // taken instead, and none: said plainly.
  if (namesItem(thing, '') !== null) {
    const fits = (f: { text: string }) => namesItem(thing, f.text) === true;
    const picks = chosen.filter(fits);
    chosen = picks.length ? picks : facts.filter(fits);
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
        item: texts.join(', '),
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
