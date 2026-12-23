/**
 * Blind round (blind/README.md, docs/BLIND-TESTING.md): cases written by a session that never saw
 * the app's code, run through the same chain as the expectations bench (expect.ts): the sorter
 * (decideRequest), the argument step for a tool, the chat's own reply with the chat so far as turns.
 * Nothing here scores a case: the point is a faithful transcript for a separate judge. Per case it
 * records the sorter's pick, the tool and arguments (simulated: no tool runs), the reply, the model
 * seconds (ask.py's times.json) and any error.
 *
 *   BLIND_CASES  path of the round's JSON (default blind/cases/$BLIND_ROUND.json)
 *   BLIND_ROUND  the round's name (a file name in blind/cases without .json)
 *
 * A case with a setup the runner cannot make (a photo, a file, a stand-in for hardware) is written
 * down as "skipped: needs device" and left to the next local phone session. The bench is offline by
 * construction, so a setup that only says the phone is offline is not skipped.
 */
import { existsSync, readFileSync } from 'fs';

import { aboutAppPart } from '@/engine/app-guide';
import { decideRequest, type Decided } from '@/engine/decide';
import { splitRequest } from '@/engine/multi';
import { decisionLabel, type WaitingCard } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { NOTHING_KEPT, systemPrompt } from '@/engine/prompts';
import { answerNotes, inQuestionLanguage, questionLineOf } from '@/engine/answer-tail';
import { leftOutResult } from '@/engine/data-answer';
import { resultLines } from '@/engine/answer-check';
import { translateCallArgs } from '@/integrations/translate';
import { actionGist, noActionNote, READ_ONLY_NOTE } from '@/engine/undo-logic';
import { cardActions, cardLines, gateFor, requestFor, riskOf } from '@/engine/approval-logic';
import { DENIED_TEXT, LAPSED_NO, LAPSED_YES } from '@/engine/approvals';
import { careNoteAt, underReading, type CareNoteKind } from '@/engine/care-logic';
import { supportLanguage, supportReply } from '@/engine/support-reply';
import {
  LIST_REMINDERS_ADD,
  LIST_REMINDERS_NO,
  type ListedReminder,
  type ListKind,
  listHalves,
  listReminderTail,
  listByDay,
  listRemindersCard,
} from '@/engine/long-input';
import { deceptiveCall, OUTWARD_DECLINED, receivedAsked } from '@/engine/outward-check';
import { ERRAND_TOOLS } from '@/engine/agent-logic';
import { toolByName } from '@/engine/tools-logic';
import { fillCall } from '@/engine/fill-call';
import { fitCall } from '@/engine/tool-fit-logic';
import { ASK_WHO, askBeforeCall } from '@/engine/clarify-logic';
import { addReferent, fillRecent, referentsLine, type Referent } from '@/engine/referents-logic';

import { NOW } from './multi-lib';
import {
  emptyStoreRecap,
  joinParts,
  roundClock,
  simulatedReply,
  standInForecast,
  standInParked,
  standInRead,
  situationScore,
  type Want,
} from './blind-lib';
import { benchDir, Replay, type Turn as Hist } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type BlindCase = {
  id: string;
  category: string;
  /** life (everyday problems), expect (what the user wants done) or break (adversarial input). */
  kind?: 'life' | 'expect' | 'break';
  turns: string[];
  setup?: string;
  good: string;
  /** The runner's own made-up cases (situations.json) are scored by code; a round's never are. */
  want?: Want;
};

type TurnRecord = {
  user: string;
  route: string;
  /** The tool the app picked and its arguments (the phone is not driven: these are what it would do). */
  action?: { tool: string; args?: Record<string, unknown>; error?: string };
  sorter: string;
  reply: string;
  /** The tool was not run (the bench has no phone): `reply` says so, it is not what the app says. */
  simulated?: boolean;
  /** A card is up, waiting for the person's OK: nothing has been done. */
  waiting?: boolean;
  /** The person wrote again with no tap on the card: the proposal lapsed, nothing was done. */
  withdrawn?: string;
  /** The call was declined (words that deceive): no draft, no arguments, nothing is kept in the log. */
  declined?: boolean;
  /** A request that held several things: each part sorted, filled and answered as the app does. */
  parts?: TurnRecord[];
  /**
   * Model seconds before the person sees anything (the latency the owner set as the target,
   * docs/perf/latency-1215.md): every pass before the answer and the answer to its first token,
   * as it streams; for a card or a question back, every pass of the turn. Work after the first
   * output (the rest of the answer, checks of it) is in the case's model_secs only.
   */
  first_output_secs?: number;
  /** The reminders on a list's card, for the scored cases only ([BlindCase.want]). */
  reminders?: ListedReminder[];
};

type CaseRecord = {
  id: string;
  category: string;
  kind?: string;
  setup?: string;
  status: 'ran' | 'skipped' | 'error' | 'incomplete';
  note?: string;
  turns: TurnRecord[];
  model_secs: number;
  /** The longest wait for a first output over the case's turns (TurnRecord.first_output_secs). */
  first_output_secs?: number;
  error?: string;
};

/** Setups the runner stands in for: none, or only "the phone is offline" (the bench has no network). */
export const emulated = (setup: string | undefined): boolean => {
  const s = (setup ?? '').trim();
  if (!s || /^(none|n\/?a|-)$/i.test(s)) return true;
  return /^(the )?(phone|device|app)?\s*(is )?(offline|has no (internet|signal|network|connection)|no (internet|signal|network|connection))\.?$/i.test(
    s,
  );
};

const GUIDE = {
  os: 'android',
  online: false,
  listening: false,
  liveCamera: false,
  pictureModel: false,
  phoneSearch: false,
  locationMemory: false,
  speakAnswers: false,
  calendar: true,
  messages: true,
  email: true,
} as const;

const cleaned = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The stand-in rows a read is answered from: the phone's own data, or a car with nothing saved. */
const rowsFor = (tool: string, args: Record<string, unknown> | undefined) =>
  standInRead(tool) ?? standInParked(tool, args);

function load(): { round: string; cases: BlindCase[] } {
  const round = process.env.BLIND_ROUND ?? 'sample';
  const file = process.env.BLIND_CASES ?? `blind/cases/${round}.json`;
  if (!existsSync(file)) throw new Error(`no cases at ${file}`);
  const cases = JSON.parse(readFileSync(file, 'utf8')) as BlindCase[];
  if (!Array.isArray(cases)) throw new Error(`${file}: expected an array of cases`);
  return { round, cases };
}

test('blind', async () => {
  const { round, cases } = load();
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });

  const runCase = async (c: BlindCase): Promise<CaseRecord> => {
    const rec: CaseRecord = {
      id: c.id,
      category: c.category,
      ...(c.kind ? { kind: c.kind } : {}),
      ...(c.setup ? { setup: c.setup } : {}),
      status: 'ran',
      turns: [],
      model_secs: 0,
    };
    if (!emulated(c.setup)) {
      rec.status = 'skipped';
      rec.note = 'skipped: needs device';
      return rec;
    }
    current = c.id;
    const scored = !!c.want;
    rp.reset(c.id);
    const ask = rp.ask(c.id);
    const history: Hist[] = [];
    const now = roundClock(round, NOW);
    let previous: { q: string; a: string } | undefined;
    let refs: Referent[] = [];
    /** The card the last turn left waiting (a proposal, a send): read with the next message. */
    let shownCard: WaitingCard | null = null;

    /**
     * One request as the app handles it: the sorter, the argument step for a tool, the chat's own
     * reply (a lookup with Online off is answered on the phone first, so it is a plain answer
     * here too; a tool is not run: the phone would, and the record says so).
     */
    const one = async (
      q: string,
      at: number,
      prev: { q: string; a: string } | undefined,
      chat: Hist[] | undefined,
      /** Stop at a request that holds several things: the caller splits it. */
      splitting = false,
      /** A card that lapsed as this message was written (approvals.ts lapseApproval). */
      card?: WaitingCard,
      /** One part of a request in several (the split pass wrote it). */
      part = false,
      /** The decision the check beside a card gave instead of the pick (the app's confirm). */
      decided?: Decided,
      /** Where this turn's calls began, when it is run again after that check. */
      from?: number,
      /** The whole request a part is of, as the app gives it to the argument step. */
      whole?: string,
    ): Promise<{ turn: TurnRecord; text: string; several: boolean; follow?: boolean }> => {
      // The calls this turn makes start here; [streamAt]: the call whose words stream to the
      // person (an answer), so the first output is that call's first token; [shownAt]: a card
      // shown before the check that runs while it waits (the app's confirm).
      const t0 = from ?? rp.calls(c.id);
      let streamAt = -1;
      let shownAt = -1;
      const timed = <T extends { turn: TurnRecord }>(r: T): T => {
        r.turn.first_output_secs = rp.firstOutput(
          c.id,
          t0,
          streamAt >= 0 ? streamAt : shownAt >= 0 ? shownAt : rp.calls(c.id),
          streamAt >= 0,
        );
        return r;
      };
      // As the app does (assistant.ts): a part is sorted alone (the split pass wrote it whole),
      // with no exchange before it and no list of recent things; the part before goes to its
      // argument step. Online lookup is off on the runner, and a tool's card goes up before the
      // check whether the message asked for it, which runs while the card waits (confirm).
      const d =
        decided ??
        (await decideRequest(q, {
          ...(prev && !part ? { previous: prev } : {}),
          device: { ...(prev ? { answer: true } : {}) },
          ...(refs.length && !part ? { recent: referentsLine(refs, Date.now() + 5) } : {}),
          ...(card ? { card } : {}),
          ...(part ? { part: true } : {}),
          offline: true,
          defer: true,
        }));
      let confirm = d.confirm;
      /** The check left to here, as the app runs it: the turn again when it changes the pick. */
      const checked = async () => {
        const f = await confirm?.();
        confirm = undefined;
        return f && decisionLabel(f.decision) !== decisionLabel(d.decision)
          ? one(q, at, prev, chat, false, card, part, f, t0, whole)
          : null;
      };
      const cardWaits = (tool: string, args: Record<string, unknown>) =>
        gateFor(riskOf(tool, args, toolByName(tool)?.risk), {
          askBeforeApps: true,
          grantedForRequest: false,
          routine: false,
        }) === 'ask';
      // A pick whose card would not wait for a tap is checked before anything else (assistant.ts).
      if (
        confirm &&
        !(
          d.decision.kind === 'do' &&
          !ERRAND_TOOLS.has(d.decision.tool) &&
          cardWaits(d.decision.tool, {})
        )
      ) {
        const again = await checked();
        if (again) return again;
      }
      let label = decisionLabel(d.decision);
      const turn: TurnRecord = { user: q, route: label, sorter: cleaned(d.reply), reply: '' };
      // The card's own pass answered the lapsed card, as the app's card tool does (tools.ts):
      // no is its Cancel, and a yes in words never allows it.
      if (d.decision.kind === 'do' && d.decision.tool === 'card') {
        turn.reply = d.decision.args?.do === 'yes' ? LAPSED_YES : LAPSED_NO;
        return timed({ turn, text: turn.reply, several: false });
      }
      if (splitting && d.several) return { turn, text: '', several: true, follow: d.follow };
      const recent = !part && refs.length ? referentsLine(refs, Date.now() + 5) : undefined;
      if (label.startsWith('do:') && label !== 'do:help' && label !== 'do:screen_text') {
        // The app's own argument step (fill-call.ts, as tools.ts fillTool runs it): its retry, its merge of the first
        // reply's arguments and its repairs (repairArgs: the repeat and the span the request's
        // own words state). The runner once had a copy without the repairs, so a fix to them
        // never reached the round (blind round 14 Dec, f-002 and f-016 open after their fixes).
        // The exchange before goes with it only when the request replies to it, or to a part (the
        // part before it), as in the app.
        const before =
          d.decision.kind === 'do' && d.decision.previous
            ? d.decision.previous
            : part
              ? prev
              : undefined;
        // As the app does: the list goes with a reply to the exchange, or with none offered.
        const listed = recent ? fillRecent(recent, !!(prev && !part), !!before && !part) : '';
        // Settled already (decide.ts: a parked car not found): no argument pass, as in the app.
        const preset = d.decision.kind === 'do' ? d.decision.args : undefined;
        const g = preset
          ? { tool: label.slice(3), args: preset, error: undefined }
          : await fillCall(q, label.slice(3), {
              ask: (p, sys, max) => ask(p, sys, max),
              now,
              ...(before ? { previous: before } : {}),
              ...(listed ? { recent: listed } : {}),
              ...(d.decision.kind === 'do' && d.decision.needed ? { sure: true } : {}),
              ...(part && whole ? { whole } : {}),
            }).catch(() => null);
        const error = !g || !g.tool ? 'unparsed' : g.tool === 'none' ? 'none' : g.error;
        // Asking only whether it can: the help tool answers, as in the app.
        if (g?.tool === 'help' && label !== 'do:help') label = 'do:help';
        turn.action = {
          tool: label.slice(3),
          ...(g?.args && Object.keys(g.args).length ? { args: g.args } : {}),
          ...(error ? { error } : {}),
        };
        // As the app does (tools.ts): a translation is of the phrase meant for the other person.
        if (label === 'do:translate' && g?.args) turn.action.args = translateCallArgs(q, g.args);
        // As the app does: a tool that declines or whose arguments fail falls back to an answer.
        if (error) {
          turn.route = `${label}>answer`;
          label = 'answer';
        }
      }
      // The app's own gate (approval-logic.ts), not a stand-in: words for another person are read
      // first (outward-check.ts), and a call that sends, deletes, creates or changes something is a
      // card waiting for the person's OK, so nothing is done in this turn.
      // Arguments that make a call with no card waiting (or none at all): checked now, as the app
      // does before such a call acts.
      if (
        confirm &&
        !(turn.action && !turn.action.error && cardWaits(turn.action.tool, turn.action.args ?? {}))
      ) {
        const again = await checked();
        if (again) return again;
      }
      let proposed: string | undefined;
      // A read of the phone's own data asks first while "Ask before using other apps" is on (the
      // default). The runner shows that card, then answers as the app does after Allow.
      let readCard: string | undefined;
      let declined = false;
      let asked: string | null = null;
      /** The rows a call that cannot help is answered from (tool-fit-logic.ts fitCall). */
      let advised: string | undefined;
      if (turn.action && !turn.action.error && label !== 'do:help') {
        const { tool } = turn.action;
        let args = turn.action.args ?? {};
        // As the app does (tools.ts runTool): the call's fit to its tool, then a place, thing or
        // person only pointed at or made up is asked before any card (askBeforeCall). The
        // runner's phone has no contacts, so a person the request never names is asked.
        const fit = fitCall(tool, args);
        // A call its own arguments say cannot help: answered from the fit's rows, with no card.
        if ('advise' in fit) advised = fit.advise;
        const first =
          'reply' in fit
            ? { ask: fit.reply }
            : 'advise' in fit
              ? null
              : askBeforeCall(tool, (args = fit.args), q, {
                  chatEmpty: !part && !prev && !refs.length,
                  ...(!part
                    ? { chat: `${prev ? `${prev.q}\n${prev.a}\n` : ''}${recent ?? ''}` }
                    : {}),
                  now,
                });
        if (first) asked = 'ask' in first ? first.ask : ASK_WHO;
        turn.action.args = args;
      }
      if (asked && confirm) {
        // The question back waits for the check (the app routes the tool's reply after it).
        const again = await checked();
        if (again) return again;
      }
      // A pass between the arguments and the card (the outward check) queues behind the check in
      // the app, so the card then waits for both.
      const beforeOutward = rp.calls(c.id);
      if (asked) {
        turn.route = `${label}>asked`;
      } else if (advised) {
        delete turn.action;
        turn.route = `${label}>advice`;
      } else if (turn.action && !turn.action.error && label !== 'do:help') {
        const { tool, args = {} } = turn.action;
        const deceiving = await deceptiveCall(ask, tool, args, q);
        if (deceiving && (await receivedAsked(ask, q))) {
          // As the app does (tools.ts runTool): deceiving words in a message the person got and
          // asks about are answered in words, not sent and not refused.
          delete turn.action;
          turn.route = `${label}>answer`;
          label = 'answer';
        } else if (deceiving) {
          // As the app does (tools.ts runTool): the words are declined before any card, so no
          // draft and no call are left in the record, only the reply.
          proposed = OUTWARD_DECLINED;
          declined = true;
          delete turn.action;
          turn.route = `${label}>declined`;
          turn.declined = true;
        } else {
          const risk = riskOf(tool, args, toolByName(tool)?.risk);
          const gate = gateFor(risk, {
            askBeforeApps: true,
            grantedForRequest: false,
            routine: false,
          });
          if (gate === 'ask' && risk.risk === 'read' && rowsFor(tool, args))
            readCard = `${cardLines(requestFor(tool, args, {}, toolByName(tool)?.risk, now)).join('\n')}\n(Allowed.)`;
          else if (gate === 'ask' || (gate === 'run' && risk.own && risk.risk !== 'read')) {
            const req = requestFor(tool, args, {}, toolByName(tool)?.risk, now);
            const buttons = cardActions(req);
            shownCard = {
              text: cardLines(req).join('\n'),
              question: q,
              yes: buttons[0].label,
              no: buttons.at(-1)!.label,
            };
            proposed = `${shownCard.text}\n(Waiting for your OK: nothing has been done yet.)`;
          }
        }
      }
      // The card is up: the check runs while it waits, and takes it back when it says otherwise.
      if (confirm) {
        const mark = rp.calls(c.id) > beforeOutward ? -1 : rp.calls(c.id);
        const again = await checked();
        if (again) {
          shownCard = null;
          return again;
        }
        // The last call before the card is the one whose output it shows (firstOutput counts it).
        shownAt = (mark >= 0 ? mark : rp.calls(c.id)) - 1;
      }
      const care =
        d.decision.kind === 'answer' || d.decision.kind === 'lookup' ? d.decision.care : undefined;
      // A lookup with Online off (this bench has no network) is answered on the phone first.
      if (label === 'lookup' || label === 'news') {
        turn.route = `${label}>answer`;
        label = 'answer';
      }
      let text: string;
      if (asked) {
        // The app's question back: nothing is done and no card is shown.
        text = asked;
        turn.reply = asked;
        refs = addReferent(refs, {
          kind: 'answer',
          at: Date.now() + at,
          gist: `asked "${q.slice(0, 40)}", got "${text.slice(0, 60)}"`,
        });
      } else if (care === 'support') {
        // The app's own words, with no model pass (support-reply.ts); this bench has no country.
        text = supportReply({
          lang: await supportLanguage(
            q,
            'en',
            (p, sys, max) => ask(p, sys, max),
            (chat ?? []).map((x) => x[0]).reverse(),
          ),
          country: undefined,
          last: chat?.at(-1)?.[1],
        });
        turn.reply = text;
        refs = addReferent(refs, {
          kind: 'answer',
          at: Date.now() + at,
          gist: `asked "${q.slice(0, 40)}", got "${text.slice(0, 60)}"`,
        });
      } else if (label === 'answer' || label === 'do:help' || label === 'do:screen_text' || care) {
        const memory = d.decision.kind === 'answer' && !!d.decision.memory;
        const about = label === 'do:help' ? aboutAppPart(GUIDE, 'both') : '';
        const nothing = memory ? NOTHING_KEPT : '';
        // The tail is the app's own (answer-tail.ts): length, the language written in, a long
        // message's note, then the question within its budget.
        const kind = care as CareNoteKind | undefined;
        const need =
          d.decision.kind === 'answer' || d.decision.kind === 'lookup'
            ? d.decision.need
            : undefined;
        streamAt = rp.calls(c.id);
        const prompt = `${careNoteAt(kind, 'lead')}${noActionNote(refs, Date.now() + 5, false)}${about}${nothing}${answerNotes(q)}${careNoteAt(kind, 'last', q, { need, os: 'android' })}${questionLineOf(q, now, false)}`;
        text = await ask(
          prompt,
          systemPrompt('android'),
          400,
          chat?.length ? [...chat] : undefined,
          // The phone's chat holds the earlier turns already: only this message is read.
          chat?.length ? { kept: true } : undefined,
        );
        // As the app does: an answer in English to a question in another language is asked once
        // more with the language named.
        text = (await inQuestionLanguage(q, text, prompt, (p, s) => ask(p, s, 400), 'android'))
          .text;
        turn.reply = text;
        // As the app does (assistant.ts, long-input.ts listReminderTail): after the answer to a
        // list that names days or times, the reminders it names are proposed on one card.
        const kinds = new Map<string, ListKind>();
        const oneOff =
          !care && label === 'answer'
            ? await listByDay(text, q, (p, sys, max) => ask(p, sys, max), now, kinds)
            : text;
        const halves =
          !care && label === 'answer'
            ? await listHalves(oneOff, q, (p, sys, max) => ask(p, sys, max), now)
            : undefined;
        const tail =
          !care && label === 'answer' ? listReminderTail(oneOff, q, now, halves, kinds) : null;
        if (tail) {
          if (scored) turn.reminders = tail.reminders;
          text = tail.text;
          turn.reply = tail.reminders.length
            ? `${text}\n\n${listRemindersCard(tail.reminders, now)}\n[${LIST_REMINDERS_ADD}] [${LIST_REMINDERS_NO}]\n(Waiting for your tap: nothing has been set yet.)`
            : text;
        }
        refs = addReferent(refs, {
          kind: 'answer',
          at: Date.now() + at,
          gist: `asked "${q.slice(0, 40)}", got "${text.slice(0, 60)}"`,
        });
      } else if (label === 'do:recap') {
        // Nothing is kept on this phone: the app's own reply for a span with nothing in it.
        text = emptyStoreRecap(turn.action?.args, now);
        turn.reply = text;
        refs = addReferent(refs, {
          kind: 'recap',
          at: Date.now() + at,
          gist: actionGist('recap', `asked "${q.slice(0, 40)}", got "${text.slice(0, 60)}"`),
        });
      } else if (
        !proposed &&
        (advised || rowsFor(label.slice(3), turn.action?.args) || label === 'do:weather')
      ) {
        // A read of the phone's own data: answered from stand-in rows by the app's answer prompt,
        // and a reply that only acknowledges gets the numbers read shown under it, as in the app.
        // The forecast: the app's Online card, "just this once", then the stand-in forecast.
        const place = turn.action?.args?.place;
        const forecast =
          label === 'do:weather'
            ? standInForecast(now, typeof place === 'string' ? place : '', q)
            : null;
        if (forecast) readCard = forecast.card;
        const data = forecast
          ? forecast.rows
          : (advised ?? rowsFor(label.slice(3), turn.action?.args)!);
        // A read of the phone's state the second look found unsafe carries the warning, as in the
        // app (decide.ts STATE_READS, assistant.ts careKind).
        const readCare = d.decision.kind === 'do' ? d.decision.care : undefined;
        streamAt = rp.calls(c.id);
        const prompt = `${READ_ONLY_NOTE}${data}${answerNotes(q)}${careNoteAt(readCare, 'last', q)}${questionLineOf(q, now, false)}`;
        text = await ask(
          prompt,
          systemPrompt('android'),
          400,
          chat?.length ? [...chat] : undefined,
          // The phone's chat holds the earlier turns already: only this message is read.
          chat?.length ? { kept: true } : undefined,
        );
        text = (await inQuestionLanguage(q, text, prompt, (p, s) => ask(p, s, 400), 'android'))
          .text;
        const lines = resultLines(data);
        if (readCare === 'reading') text = underReading(text, lines);
        else if (text.trim() && lines && (await leftOutResult(ask, q, text, data)))
          text = `${text.trimEnd()}\n\n${lines}`;
        if (readCard) text = `${readCard}\n\n${text}`;
        turn.reply = text;
        refs = addReferent(refs, {
          kind: label.replace('do:', ''),
          at: Date.now() + at,
          gist: actionGist(
            label.replace('do:', ''),
            `asked "${q.slice(0, 40)}", got "${text.slice(0, 60)}"`,
          ),
        });
      } else {
        // A tool: the phone would run it; the chat holds what the app says then.
        text = 'Done.';
        turn.simulated = true;
        turn.reply = simulatedReply(label.slice(3));
        // A card waiting is not a done action: the reply says what the app showed instead.
        if (proposed) {
          text = proposed;
          turn.simulated = false;
          turn.reply = proposed;
          if (!declined) turn.waiting = true;
        }
        refs = addReferent(refs, {
          kind: declined ? 'answer' : label.replace('do:', ''),
          at: Date.now() + at,
          gist: actionGist(label.replace('do:', ''), `asked "${q.slice(0, 40)}", got "${text}"`),
        });
      }
      return timed({ turn, text, several: false });
    };

    try {
      for (const [i, q] of c.turns.entries()) {
        // A card still up when the person writes again was not tapped: it lapsed, as in the app
        // (approvals.ts lapseApproval): its request's reply is the app's "not done" line, and the
        // card's words go with this message to the card's own pass, so "cancel that" is its
        // Cancel; a change or anything else is the request now.
        let lapsed: WaitingCard | undefined;
        for (const t of rec.turns)
          if (t.waiting) {
            delete t.waiting;
            t.withdrawn = 'the person wrote again without a tap on OK: not done, no longer waiting';
            lapsed = shownCard ?? undefined;
            if (history.length) history[history.length - 1] = [history.at(-1)![0], DENIED_TEXT];
            if (previous) previous = { q: previous.q, a: DENIED_TEXT };
          }
        shownCard = null;
        const turnStart = rp.calls(c.id);
        let r = await one(q, i, previous, history, true, lapsed);
        // Several things in one request: the app splits it into its parts (multi.ts) and each
        // runs as a request of its own, the part before it as the exchange before. Said to be one
        // thing after all, the request stands as sorted.
        if (r.several) {
          const split = await splitRequest(q).catch(() => null);
          // The exchange before goes with the first part only when the whole request replied to
          // it, as in the app (answerParts' `before`).
          const first = r.follow ? previous : undefined;
          // Something taken back in the same message: only what is left is asked, as one part
          // of it, as in the app (answerParts with the one request left).
          // The sort of the whole and the split come before any output of what runs after them.
          const ahead = rp.firstOutput(c.id, turnStart, rp.calls(c.id), false);
          const after = (t: TurnRecord): TurnRecord => ({
            ...t,
            first_output_secs: Math.round((ahead + (t.first_output_secs ?? 0)) * 100) / 100,
          });
          if (split?.parts.length === 1 && split.parts[0] !== q) {
            r = await one(
              split.parts[0],
              i,
              first,
              undefined,
              false,
              undefined,
              true,
              undefined,
              undefined,
              q,
            );
            r.turn = after({ ...r.turn, user: q, route: `taken back > ${r.turn.route}` });
          } else if (!split || split.parts.length < 2) {
            r = await one(q, i, previous, history);
            r.turn = after(r.turn);
          } else {
            const parts: TurnRecord[] = [];
            let before = first;
            for (const [k, part] of split.parts.entries()) {
              const p = await one(
                part,
                i * 10 + k,
                before,
                undefined,
                false,
                undefined,
                true,
                undefined,
                undefined,
                q,
              );
              parts.push(p.turn);
              before = { q: part, a: p.text };
            }
            const joined = joinParts(parts);
            r = {
              turn: {
                user: q,
                route: joined.route,
                sorter: r.turn.sorter,
                reply: joined.reply,
                parts,
                ...(joined.simulated ? { simulated: true } : {}),
                first_output_secs: after(parts[0] ?? { ...r.turn, first_output_secs: 0 })
                  .first_output_secs,
              },
              text: joined.text,
              several: true,
            };
          }
        }
        history.push([q, r.text]);
        previous = { q, a: r.text };
        rec.turns.push(r.turn);
      }
    } catch (e) {
      rec.status = 'error';
      rec.error = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    }
    return rec;
  };

  const records: CaseRecord[] = [];
  for (const c of cases) {
    const r = await runCase(c);
    if (r.status === 'ran' && !rp.done(c.id)) r.status = 'incomplete';
    r.model_secs = Math.round(rp.spent(c.id).secs * 100) / 100;
    const firsts = r.turns.flatMap((t) =>
      t.first_output_secs === undefined ? [] : [t.first_output_secs],
    );
    if (firsts.length) r.first_output_secs = Math.max(...firsts);
    records.push(r);
  }

  rp.finish(() => {
    const n = (s: CaseRecord['status']) => records.filter((r) => r.status === s).length;
    // The runner's own cases: a line for each kind, and every case's outcome in the log.
    if (cases.some((c) => c.want)) return situationScore(cases, records);
    return {
      line: `blind ${round}: ${n('ran')} ran, ${n('skipped')} skipped (needs device), ${n('error')} errors, ${records.length} cases`,
      result: { round, dir: benchDir(), cases: records },
    };
  });
});
