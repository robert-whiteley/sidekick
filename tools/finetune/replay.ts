/**
 * Replay rows: every model pass the app runs for a made-up request, with the stock model's own
 * reply as the target, so a tuned model keeps the passes it was not tuned for (the split of a
 * request that asks several things, the reply and "was it asked" checks, cards and drafts, a
 * premise check, a plan read from a list, settings, chat answers).
 *
 * The app's own code runs under jest and its model calls are answered from the replies ask.py
 * wrote, the way the benches do it (bench/llm/replay.ts), but the requests come from
 * scenarios.py, never from a bench. replay_rows.py turns the calls and replies into rows.
 *
 *   BENCH_DIR=<dir> FT_OUT=<dir> npx jest --ci --silent --testMatch '<rootDir>/tools/finetune/replay.ts'
 *   python -I bench/llm/ask.py MODEL.litertlm <dir>      (repeat both until pending.json is empty)
 *
 * Reads FT_OUT/replay-in.jsonl; writes BENCH_DIR/pending.json (for ask.py), calls.json (every
 * call: system, prompt, token limit) and flows.json (what the app decided for each scenario).
 */
import { createHash } from 'crypto';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

import { answerNotes, inQuestionLanguage, questionLineOf } from '@/engine/answer-tail';
import { decideRequest } from '@/engine/decide';
import { decisionLabel, type Heard, type WaitingCard } from '@/engine/decide-logic';
import type { DeviceState } from '@/engine/device-tools-logic';
import { fillCall } from '@/engine/fill-call';
import { askLlm } from '@/engine/llm';
import * as longInput from '@/engine/long-input';
import { splitRequest } from '@/engine/multi';
import {
  parsePremise,
  PREMISE_SYSTEM,
  PREMISE_TOKENS,
  premiseNote,
  premisePrompt,
} from '@/engine/premise-logic';
import { questionPart, systemPrompt } from '@/engine/prompts';
import { referentsLine } from '@/engine/referents-logic';
import * as settingEnd from '@/integrations/setting-end';

import { benchDir, Replay } from '../../bench/llm/replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const OUT = process.env.FT_OUT ?? 'ft-out';

type Scenario = {
  id: string;
  /** decide: sort, split, fill (and answer); chat: an answer; premise; week: a plan from a list; setting; end. */
  flow: 'decide' | 'chat' | 'premise' | 'week' | 'setting' | 'end' | 'fill';
  /** fill: the tool whose arguments are filled (the whole argument step, as the app runs it). */
  tool?: string;
  q: string;
  /** The sorter's right reply, when known by construction (several words for several things). */
  label?: string;
  /** Ask the split pass whatever the sorter said (the request is known to hold several things). */
  split?: boolean;
  /** Also ask for the answer in words when no tool is picked. */
  answer?: boolean;
  previous?: { q: string; a: string };
  card?: WaitingCard;
  draftOpen?: boolean;
  photo?: boolean;
  file?: boolean;
  mail?: boolean;
  heard?: Heard;
  /** The state of the phone: a text being read aloud, the screen readable, the camera on, ... */
  device?: DeviceState;
  /** The things the chat dealt with lately, newest first: what and how many minutes ago. */
  referents?: { kind: string; gist: string; mins: number }[];
};

/** A few clocks, so the passes that read "now" see more than one day and hour. */
const CLOCKS = [
  new Date(2026, 10, 18, 9, 30),
  new Date(2026, 10, 28, 10, 0),
  new Date(2026, 11, 3, 16, 45),
  new Date(2027, 0, 11, 20, 10),
];
const clockOf = (id: string) => {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CLOCKS[h % CLOCKS.length];
};

test('replay rows', async () => {
  const dir = benchDir();
  const rp = new Replay(dir);
  const scenarios: Scenario[] = readFileSync(join(OUT, 'replay-in.jsonl'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Scenario);
  const calls: Record<string, { system: string; prompt: string; max: number }> = {};
  const flows: Record<string, unknown> = {};
  /** The model for one item: each call is noted under the key its reply is stored at. */
  // The prompt each kept reply answered (a short hash): when the app's prompts change, the reply
  // kept under the same key is for another prompt and is asked again.
  const askedFile = join(dir, 'asked.json');
  const asked: Record<string, string> = existsSync(askedFile)
    ? (JSON.parse(readFileSync(askedFile, 'utf8')) as Record<string, string>)
    : {};
  const model = (item: string) => {
    const ask = rp.ask(item);
    return async (prompt: string, system: string, max: number): Promise<string> => {
      const key = `${item}#${rp.calls(item)}`;
      calls[key] = { system, prompt, max };
      const h = createHash('sha1').update(`${system}\u0000${prompt}`).digest('hex').slice(0, 16);
      if (key in rp.replies && asked[key] !== undefined && asked[key] !== h) delete rp.replies[key];
      asked[key] = h;
      return ask(prompt, system, max);
    };
  };
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await model(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const chat = (id: string, q: string, now: Date, before = '', max = 220) =>
    model(id)(
      `${before}${answerNotes(q)}${questionLineOf(q, now, false)}`,
      systemPrompt('android'),
      max,
    );

  for (const s of scenarios) {
    const now = clockOf(s.id);
    const ask = model(s.id);
    const recent = s.referents
      ? referentsLine(
          s.referents.map((x) => ({
            kind: x.kind,
            gist: x.gist,
            at: now.getTime() - x.mins * 60_000,
          })),
          now.getTime(),
        )
      : '';
    if (s.flow === 'chat') {
      await chat(s.id, s.q, now);
      continue;
    }
    if (s.flow === 'premise') {
      const reply = await ask(premisePrompt(s.q), PREMISE_SYSTEM, PREMISE_TOKENS);
      if (!rp.done(s.id)) continue;
      const p = parsePremise(reply);
      const note = premiseNote(p, false);
      await model(s.id)(
        `${note}${answerNotes(s.q)}${questionPart(s.q, now)}`,
        systemPrompt('android'),
        220,
      );
      flows[s.id] = { verdict: p?.verdict ?? null };
      continue;
    }
    if (s.flow === 'week') {
      const prompt = `${answerNotes(s.q)}${questionLineOf(s.q, now, false)}`;
      let answer = await ask(prompt, systemPrompt('android'), 400);
      if (!rp.done(s.id)) continue;
      answer = (
        await inQuestionLanguage(s.q, answer, prompt, (p, sys) => ask(p, sys, 400), 'android')
      ).text;
      const oneOff = await longInput.withoutRegular(answer, s.q, ask, now).catch(() => answer);
      await longInput.listHalves(oneOff, s.q, ask, now);
      flows[s.id] = { list: longInput.isListInput(s.q) };
      continue;
    }
    if (s.flow === 'end') {
      const until = await settingEnd.settingEndRead(s.q, now, ask);
      flows[s.id] = { until };
      continue;
    }
    if (s.flow === 'fill' && s.tool) {
      const g = await fillCall(s.q, s.tool, {
        ask,
        now,
        ...(s.previous ? { previous: s.previous } : {}),
        ...(recent ? { recent } : {}),
      }).catch(() => null);
      flows[s.id] = { tool: g?.tool ?? null, args: g?.args ?? null, error: g?.error ?? null };
      continue;
    }
    if (s.flow === 'setting') {
      const g = await fillCall(s.q, 'app_setting', { ask, now }).catch(() => null);
      flows[s.id] = { args: g?.args ?? null, error: g?.error ?? null };
      continue;
    }
    // decide: as the app takes a request (assistant.ts), with the state the scenario gives.
    current = s.id;
    const d = await decideRequest(s.q, {
      ...(s.previous ? { previous: s.previous } : {}),
      ...(recent ? { recent } : {}),
      ...(s.device ? { device: s.device } : {}),
      ...(s.photo ? { photo: true } : {}),
      ...(s.file ? { file: true } : {}),
      ...(s.mail ? { mail: true } : {}),
      ...(s.card ? { card: s.card } : {}),
      ...(s.draftOpen ? { draftOpen: true, draft: s.previous?.a } : {}),
      ...(s.heard ? { heard: s.heard } : {}),
    });
    if (!rp.done(s.id)) continue;
    const label = decisionLabel(d.decision);
    const flow: Record<string, unknown> = { label, reply: d.reply, several: d.several };
    flows[s.id] = flow;
    if (d.several || s.split) {
      const splitId = `${s.id}:split`;
      current = splitId;
      const { parts, reply } = await splitRequest(s.q);
      flow.split = reply;
      flow.parts = parts;
      if (!rp.done(splitId)) continue;
      if (parts.length > 1) {
        const labels: string[] = [];
        for (let i = 0; i < parts.length; i++) {
          const id = `${s.id}:part${i}`;
          current = id;
          const r = await decideRequest(parts[i], { part: true });
          const l = decisionLabel(r.decision);
          labels.push(l);
          if (!rp.done(id) || !l.startsWith('do:')) continue;
          await fillCall(parts[i], l.slice(3), {
            ask: model(id),
            now,
            ...(i ? { previous: { q: parts[i - 1], a: 'Done.' } } : {}),
          }).catch(() => null);
        }
        flow.partLabels = labels;
        continue;
      }
    }
    if (label.startsWith('do:')) {
      const g = await fillCall(s.q, label.slice(3), {
        ask,
        now,
        ...(s.previous && d.follow ? { previous: s.previous } : {}),
        ...(recent ? { recent } : {}),
      }).catch(() => null);
      flow.args = g?.args ?? null;
    } else if (s.answer && label === 'answer') {
      await chat(s.id, s.q, now);
    }
  }
  writeFileSync(join(dir, 'pending.json'), JSON.stringify({ items: rp.pending }));
  writeFileSync(join(dir, 'calls.json'), JSON.stringify(calls));
  writeFileSync(askedFile, JSON.stringify(asked));
  writeFileSync(join(dir, 'flows.json'), JSON.stringify(flows));
  expect(scenarios.length).toBeGreaterThan(0);
});
