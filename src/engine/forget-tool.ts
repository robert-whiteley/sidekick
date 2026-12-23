/**
 * "Forget my test locker code" (remember tool, do: forget): the saved fact the request names is
 * removed only after a confirmation card that says exactly what. A plain answer once said it had
 * forgotten while nothing was removed (phone, vc13).
 *
 * Which fact: the ones whose words the request itself shares (forget-fact-logic.ts factsNamed,
 * in any language), never one the model reached for from the chat before ("forget it" after a
 * question about a fact names none: nothing is offered). The model says once whether the request
 * tells Sidekick to forget the best of them (FORGET_FACT_SYSTEM), unless the sorter's step has
 * asked that already ([judged]); with several as near, it picks among those, and a pick that is
 * not one fact gets a card for each, so no more goes than was asked for. No fact named, or a no:
 * said plainly, nothing forgotten.
 */
import {
  forgetAsk,
  forgetCard,
  forgetWhich,
  forgottenLine,
  noteForgotten,
  NOTHING_NAMED,
  nothingToForget,
} from '@/integrations/forget-logic';
import { screenLink } from '@/integrations/open-item';
import type { PlannedAction } from '@/integrations/types';
import { deleteFact, savedFacts } from '@/memory/store';

import { record } from './activity';
import { continueAfter } from './continue-request';
import { pickFromList, type Ask } from './data-answer';
import {
  factsNamed,
  FORGET_FACT_SYSTEM,
  FORGET_FACT_TOKENS,
  forgetFactPrompt,
  parseForgetFact,
} from './forget-fact-logic';
import { errorLabel } from './log';
import { notices } from './notices';

const LINK = screenLink('Open memory', '/memory');

type Fact = { id: number; text: string };

/** The card for [chosen] (one card removes exactly these), under [key]. */
function offer(chosen: Fact[], key: string, byVoice: boolean) {
  const texts = chosen.map((f) => f.text);
  const card = forgetCard(texts);
  continueAfter({
    key,
    text: card.card,
    label: card.button,
    approval: true,
    noRerun: true,
    byVoice,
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
}

export async function forgetTool(
  what: string,
  question: string,
  ask: Ask,
  /** The sorter's step asked already whether the request forgets its best fact, and it does. */
  judged = false,
): Promise<PlannedAction> {
  const thing = what.trim() || question.trim();
  const none = (text: string): PlannedAction => ({ kind: 'reply', text, links: [LINK] });
  const facts = (await savedFacts()).filter((f) => f.status === 'saved');
  if (!facts.length) return none(nothingToForget(thing));
  // The request's own words name the fact. What the argument pass wrote may come from the chat
  // before it ("forget it" was filled with the last question, and its fact would have been
  // offered): only when it is the request's own wording does it say which thing was not found.
  const named = factsNamed(
    question,
    facts.map((f) => f.text),
  ).map((n) => facts[n.index]);
  if (!named.length) {
    const said = what.trim() && factsNamed(what, [question]).length > 0;
    return none(said ? nothingToForget(what.trim()) : NOTHING_NAMED);
  }
  if (!judged) {
    const reply = await ask(
      forgetFactPrompt(question, named[0].text),
      FORGET_FACT_SYSTEM,
      FORGET_FACT_TOKENS,
    ).catch(() => '');
    if (parseForgetFact(reply) !== true) return none(NOTHING_NAMED);
  }
  let chosen = named.slice(0, 1);
  if (named.length > 1) {
    const picked = await pickFromList(
      ask,
      question,
      'Facts the user asked me to remember',
      named.map((f) => f.text),
    );
    chosen = picked?.length === 1 ? [named[picked[0]]] : named;
  }
  if (chosen.length > 1) {
    for (const f of chosen) offer([f], `forget-facts:${f.id}`, false);
    console.log(`[memory] forget: ${chosen.length} facts match, asked which`);
    return { kind: 'reply', text: forgetWhich(chosen.map((f) => f.text)), links: [LINK] };
  }
  offer(chosen, 'forget-facts', true);
  return { kind: 'reply', text: forgetAsk(chosen.map((f) => f.text)), links: [LINK] };
}
