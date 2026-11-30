/**
 * The smart_home tool: the user's own Home Assistant box (opt-in, off by default; Settings →
 * Connections → Smart home). The device list is read from the box when a request needs it, the
 * model picks the devices meant from that real list and answers state questions from the raw
 * states (data-answer.ts); code only maps the action to the box's service. Anything that opens
 * up the home (unlock, disarm, open a garage, door or gate) waits for a confirmation card.
 *
 * Untested on real hardware (no box to test with): see __tests__/home-assistant-test.ts.
 */
import {
  callService,
  HaError,
  homeAssistantConfig,
  homeStates,
} from '@/integrations/home-assistant';
import {
  actionWords,
  confirmCard,
  type HaConfig,
  type HaState,
  type HomeAction,
  homeEntities,
  nameLine,
  needsConfirm,
  problemText,
  type ServiceCall,
  serviceFor,
  stateLine,
} from '@/integrations/home-assistant-logic';
import { screenLink } from '@/integrations/open-item';
import type { PlannedAction } from '@/integrations/types';

import { record } from './activity';
import { continueAfter } from './continue-request';
import { answerFromData, pickFromList, type Ask } from './data-answer';
import { notices } from './notices';
import { getSettings } from './settings';

const PAGE = screenLink('Open Smart home', '/settings/connections/smart-home');
/** The most names put before the model to pick from (each costs prompt tokens on a phone). */
const MAX_NAMES = 120;

/** A reply; `done` is added by a path that acted (activity-logic.ts). */
type Reply = Extract<PlannedAction, { kind: 'reply' }>;
const reply = (text: string, link = false): Reply => ({
  kind: 'reply',
  text,
  links: link ? [PAGE] : undefined,
});

const problem = (e: unknown): PlannedAction => {
  const kind = e instanceof HaError ? e.kind : 'unreachable';
  // Nothing about the request is logged: not the address, the token or the device.
  console.log('[home] request failed');
  return reply(problemText(kind), kind !== 'refused');
};

async function run(cfg: HaConfig, calls: ServiceCall[]): Promise<number> {
  let failed = 0;
  for (const c of calls) {
    try {
      await callService(cfg, c);
    } catch (e) {
      if (e instanceof HaError && e.kind !== 'refused') throw e;
      failed++;
    }
  }
  return failed;
}

export type SmartHomeCall = { do: HomeAction; value: string };

export async function smartHomeTool(
  a: SmartHomeCall,
  question: string,
  ask: Ask,
  now: Date,
  /** A routine's request can carry outside text: it may read states, never act. */
  routine = false,
): Promise<PlannedAction> {
  const cfg = await homeAssistantConfig();
  if (!cfg)
    return reply(
      'Smart home isn’t set up. It works with a Home Assistant box on your own Wi-Fi: enter its address and access token in Settings → Connections → Smart home.',
      true,
    );
  if (!getSettings().smartHome)
    return reply('Smart home is off. Turn it on in Settings → Connections → Smart home.', true);
  if (routine && a.do !== 'state')
    return reply('A routine can read your smart home but not change it.');
  let states: HaState[];
  try {
    states = await homeStates(cfg);
  } catch (e) {
    return problem(e);
  }
  const pool = homeEntities(states, a.do !== 'state').slice(0, MAX_NAMES);
  if (!pool.length) return reply('Your Home Assistant box reports no devices.');
  const picked = await pickFromList(
    ask,
    question,
    "The devices in the user's home",
    pool.map(nameLine),
    a.do === 'state'
      ? 'Name every device whose state helps answer the request.'
      : 'Name only the devices the request is about.',
  );
  const chosen = (picked ?? []).map((i) => pool[i]);
  if (!chosen.length)
    return reply('I couldn’t tell which device you mean. Say its name as it is in Home Assistant.');
  if (a.do === 'state') {
    const data = chosen.map(stateLine).join('\n');
    const said = await answerFromData(
      ask,
      question,
      "States from the user's Home Assistant",
      data,
      now,
    );
    return reply(said ?? data);
  }
  const calls: ServiceCall[] = [];
  const able: HaState[] = [];
  for (const e of chosen) {
    const c = serviceFor(e, a.do, a.value);
    if (c) {
      calls.push(c);
      able.push(e);
    }
  }
  if (!calls.length)
    return reply(
      a.do === 'set' && !a.value.trim()
        ? 'What should it be set to?'
        : `I can’t ${actionWords(a.do, chosen, a.value)}: that device has no such action.`,
    );
  const words = actionWords(a.do, able, a.value);
  const done = (failed: number) =>
    failed === calls.length
      ? `Your Home Assistant box refused to ${words}.`
      : `Asked your Home Assistant box to ${words}${failed ? ` (${failed} refused)` : ''}.`;
  if (able.some((e, i) => needsConfirm(e, calls[i]))) {
    const card = confirmCard(a.do, able);
    continueAfter({
      key: 'smart-home',
      text: card.card,
      label: card.button,
      approval: true,
      noRerun: true,
      run: async () => {
        let text: string;
        let ok = false;
        try {
          const failed = await run(cfg, calls);
          text = done(failed);
          ok = failed < calls.length;
        } catch (e) {
          const p = problem(e);
          text = p.kind === 'reply' ? p.text : '';
        }
        record({
          tool: 'smart_home',
          kind: 'phone',
          app: 'Home Assistant',
          item: a.do,
          open: null,
          status: ok ? 'done' : 'failed',
          note: text,
          by: 'sidekick',
        });
        notices.post({ key: `smart-home:${Date.now()}`, kind: 'info', text });
        return true;
      },
    });
    return reply(
      `To ${words}, tap ${card.button} on the card below. Nothing happens until you do.`,
    );
  }
  try {
    const failed = await run(cfg, calls);
    return { ...reply(done(failed)), done: failed < calls.length };
  } catch (e) {
    return problem(e);
  }
}
