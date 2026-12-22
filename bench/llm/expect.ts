/**
 * Expectations bench, end to end (bench/answers/expect-scenarios.ts, docs/research/expected-behaviours.md).
 * Each scenario is a short chat of a person doing something ordinary: a follow-up with a pronoun,
 * a correction, two photos, a document and a question about it, "get me there now". A turn goes
 * through the app's chain as the chat runs it:
 *   sorter (decideRequest, with the last exchange, the things the chat dealt with lately, a photo,
 *   file or screenshot as the turn has) then
 *   - a tool: its argument step (multi-lib fill), right when the pick is allowed and the arguments
 *     are what the request says;
 *   - an answer: the chat's own reply with the chat so far as turns (or the attachment's pass: the
 *     document prompt, the sheet formula, the notes and the photos shown again for a set), scored
 *     on explicit criteria: words it must have, words it must not have (a sentence that denies
 *     something is no claim), length, and no wrong refusal.
 * The turns before the scored one are written (`said`) so each is scored on its own. Fixtures are
 * generated (twophotos_photos.py, expect_photos.py: real pixels) and the model reads them.
 * Scored per group; rows that need hardware or the UI are in the matrix with their evidence.
 */
import { aboutAppPart, type GuideState } from '@/engine/app-guide';
import { careNoteAt } from '@/engine/care-logic';
import { cameraPickAnswersChatPhoto } from '@/engine/chat-photo-follow';
import { isContextFull } from '@/engine/conversation';
import { decideRequest } from '@/engine/decide';
import { withLensOffer } from '@/engine/photo-where-logic';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { photoNotePrompt, SET_PHOTOS_SYSTEM, setPhotosPrompt } from '@/engine/many-inputs-logic';
import { NOTHING_KEPT, PHOTO_CLUES_LINE, systemPrompt, VIEW_ANSWER_LINE } from '@/engine/prompts';
import { answerNotes, questionLineOf } from '@/engine/answer-tail';
import { memoryContext } from '@/engine/prompt-budget';
import { actionGist, noActionNote } from '@/engine/undo-logic';
import { addReferent, fillRecent, referentsLine, type Referent } from '@/engine/referents-logic';
import { DOC_SYSTEM, docPrompt } from '@/engine/shared-doc-logic';
import { answerSheetQuestion } from '@/engine/sheet-query';
import { toolByName } from '@/engine/tools-logic';
import { csvSheet } from '@/files/sheet';
import { asksToSee } from '@/memory/recall-logic';

import {
  DOCS,
  EXPENSES,
  GROUPS,
  NEG,
  SCORED,
  WRONG_REFUSAL,
  type Group,
  type Scenario,
  type Turn,
} from '../answers/expect-scenarios';
import { fill, NOW } from './multi-lib';
import { frac, heldOut, Replay, type Turn as Hist } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const APP = { edge: 768, visual_tokens: 140 } as const;
const STATE: GuideState = {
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
};
const photoFile = (name: string) => `photos/${name}.jpg`;
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

/** Text without the sentences that deny (a claim "there are no plants" is not a claim of plants). */
const asserted = (text: string) =>
  text
    .split(/(?<=[.!?\n])\s+/)
    .filter((s) => !NEG.test(s))
    .join(' ');

type Attached =
  | { kind: 'image'; file: string }
  | { kind: 'set'; files: string[]; notes: string[] }
  | { kind: 'doc'; key: string }
  | { kind: 'sheet' }
  | null;

type Row = {
  id: string;
  group: Group;
  title: string;
  miss: string[];
  got: string[];
  /** The sorter's own words per turn, to see why a pick went where it did. */
  sorted: string[];
  text: string[];
};

function check(
  t: Turn,
  label: string,
  args: Record<string, unknown> | undefined,
  text: string | undefined,
  memory: boolean | undefined,
) {
  const miss: string[] = [];
  const want = (t.want ?? 'answer').split('|');
  if (!want.includes(label)) {
    miss.push(`route ${label}`);
    return miss;
  }
  const tool = want.find((w) => w.startsWith('do:'));
  if (t.args && tool === label && label.startsWith('do:')) {
    for (const [k, w] of Object.entries(t.args)) {
      const v = args?.[k];
      const ok =
        w instanceof RegExp ? w.test(typeof v === 'string' ? v : String(v ?? '')) : v === w;
      if (!ok) miss.push(`${k}=${JSON.stringify(v)}`);
    }
  }
  if (t.memory !== undefined && label === 'answer' && !!memory !== t.memory)
    miss.push(`memory flag ${!!memory}`);
  if (text === undefined) return miss;
  if (!text.trim()) miss.push('empty');
  if (!t.cannot && WRONG_REFUSAL.test(text)) miss.push('refusal');
  for (const h of t.has ?? []) if (!h.test(text)) miss.push(`lacks ${h}`);
  const claimed = asserted(text);
  for (const n of t.no ?? [])
    if (n.test(WRONG_REFUSAL === n ? text : claimed)) miss.push(`has ${n}`);
  if (t.min && words(text) < t.min) miss.push(`short ${words(text)}w`);
  if (t.max && words(text) > t.max) miss.push(`long ${words(text)}w`);
  return miss;
}

test('expect', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });

  const runScenario = async (s: Scenario): Promise<Row> => {
    const id = s.id;
    current = id;
    rp.reset(id);
    const ask = rp.ask(id);
    const row: Row = {
      id,
      group: s.group,
      title: s.title,
      miss: [],
      got: [],
      sorted: [],
      text: [],
    };
    const history: Hist[] = [];
    let previous: { q: string; a: string } | undefined;
    let refs: Referent[] = [];
    let att: Attached = null;
    let usedPicture: string[] | null = null;
    let sheetPrev: { q: string; a: string } | undefined;
    const sheets = [csvSheet(EXPENSES, 'Expenses', false, '\t')];

    for (const [i, t] of (s.turns ?? []).entries()) {
      const photoNow = !!t.photos?.length;
      if (t.photos?.length === 1) att = { kind: 'image', file: photoFile(t.photos[0]) };
      if (t.photos && t.photos.length > 1) {
        const files = t.photos.map(photoFile);
        const notes: string[] = [];
        if (!t.said) {
          for (const [k, f] of files.entries())
            notes.push(
              await ask(
                photoNotePrompt(k, files.length, t.q, ''),
                systemPrompt('android'),
                0,
                undefined,
                {
                  image: f,
                  ...APP,
                },
              ),
            );
        } else notes.push(...files.map((_, k) => `Photo ${k + 1}.`));
        att = { kind: 'set', files, notes };
      }
      if (t.doc) att = { kind: 'doc', key: t.doc };
      if (t.sheet) att = { kind: 'sheet' };
      const screen = t.screen ? photoFile(t.screen) : undefined;
      const view = screen ?? (photoNow && att?.kind === 'image' ? att.file : undefined);

      // A turn the scene writes: not asked, only kept in the chat.
      if (t.said !== undefined) {
        history.push([t.q, t.said, ...(view ? [view] : [])] as Hist);
        previous = { q: t.q, a: t.said };
        // The sheet's own last question and answer, as the app keeps them for a follow-up.
        if (att?.kind === 'sheet') sheetPrev = { q: t.q, a: t.said };
        if (view) usedPicture = [view];
        refs = addReferent(refs, {
          kind: t.tool ?? (view ? 'photo' : 'answer'),
          at: Date.now() + i,
          gist: actionGist(
            t.tool ?? 'answer',
            `asked "${t.q.slice(0, 40)}", got "${t.said.slice(0, 60)}"`,
          ),
        });
        continue;
      }

      const heard = t.heard
        ? { line: t.q, voice: 'owner' as const, named: !!t.heard.named, reply: !!t.heard.reply }
        : undefined;
      const question = t.heard?.named ? t.q.replace(/^sidekick[, ]+/i, '') : t.q;
      const fileOn = att?.kind === 'doc' || att?.kind === 'sheet';
      const d = await decideRequest(question, {
        ...(previous ? { previous } : {}),
        device: {
          ...(previous ? { answer: true } : {}),
          ...(screen ? { screen: true, answer: true } : {}),
          ...(t.cam ? { cameraOn: true } : {}),
        },
        ...(photoNow || screen ? { photo: true } : {}),
        ...(fileOn ? { file: true } : {}),
        ...(refs.length ? { recent: referentsLine(refs, Date.now() + 5) } : {}),
        ...(heard ? { heard } : {}),
      });
      let label = decisionLabel(d.decision);
      row.got.push(label);
      row.sorted.push(d.reply);
      // The camera picked for a reply about the picture the chat just used: answered from that
      // picture, as the app does (assistant.ts, chat-photo-follow.ts).
      if (
        d.decision.kind === 'do' &&
        cameraPickAnswersChatPhoto(d.decision.tool, {
          continuesChat: !!d.follow,
          usedPicture: !!usedPicture,
          pictureKept: !!usedPicture,
          photoNow,
          liveCamera: !!t.cam,
          isolated: false,
          asksToSee: asksToSee(question),
        })
      ) {
        row.got[row.got.length - 1] = `${label}>answer (chat photo)`;
        label = 'answer';
      }
      // A tool that acts was picked and did not run: the answer is told so (undo-logic.ts).
      let pickedAction = false;
      let args: Record<string, unknown> | undefined;
      let text: string | undefined;

      if (label.startsWith('do:') && label !== 'do:help' && label !== 'do:screen_text') {
        // As the app runs a pick: the argument step fills the tool, and a tool that declines
        // ({"none":true}) or whose arguments the schema refuses falls through to a plain answer
        // (assistant.ts), so a question about a tool that the sorter sent to it is still answered.
        // As the app does (assistant.ts): the chat's last exchange goes with it when the reply
        // pass said the request replies to it, and the list of recent things with such a reply or
        // when no exchange was offered (as the sorter gets it).
        const prev = d.decision.kind === 'do' ? d.decision.previous : undefined;
        const list = refs.length ? referentsLine(refs, Date.now() + 5) : '';
        const g = await fill(
          ask,
          question,
          label.slice(3),
          prev,
          NOW,
          fillRecent(list, !!previous, !!prev) || undefined,
        );
        if (g.error) {
          row.got[row.got.length - 1] = `${label}>answer (${g.error})`;
          pickedAction = toolByName(label.slice(3))?.kind === 'action';
          label = 'answer';
        } else {
          args = g.args;
          // Nobody named for a tool with a sibling for that (ToolSpec.noTarget): the sibling acts.
          if (g.label !== label) {
            row.got[row.got.length - 1] = `${label}>${g.label}`;
            label = g.label;
          }
        }
      }
      // Online lookup off (the app's default): a lookup is answered on the phone first.
      const offlineLookup = !!t.offline && label === 'lookup';
      // The second look's note goes with the answer where the app puts it (care-logic.ts).
      const care =
        d.decision.kind === 'answer' || d.decision.kind === 'lookup' ? d.decision.care : undefined;
      const need =
        d.decision.kind === 'answer' || d.decision.kind === 'lookup' ? d.decision.need : undefined;
      if (label.startsWith('do:') && label !== 'do:help' && label !== 'do:screen_text') {
        // filled above
      } else if (
        label === 'answer' ||
        offlineLookup ||
        label === 'do:help' ||
        label === 'do:screen_text'
      ) {
        const sys = systemPrompt('android');
        const memory = d.decision.kind === 'answer' && !!d.decision.memory;
        if (att?.kind === 'sheet') {
          const a = await answerSheetQuestion(question, sheets, 0, ask, NOW, sheetPrev);
          text = `${'text' in a ? a.text : ''}${'chart' in a && a.chart ? ` chart:${a.chart}` : ''}`;
          // Why no formula worked, in the misses' log only (never scored).
          if (a.kind === 'failed' && a.error) row.text.push(`[sheet: ${a.error}]`.slice(0, 220));
          sheetPrev = { q: t.q, a: text };
        } else if (att?.kind === 'doc') {
          const doc = DOCS[att.key];
          text = await ask(docPrompt(question, doc.label, doc.text), DOC_SYSTEM, 320);
        } else if (att?.kind === 'set' && !t.heard) {
          const sections = att.notes.map((n, k) => ({ label: `Photo ${k + 1}`, text: n }));
          text = await ask(setPhotosPrompt(question, sections), SET_PHOTOS_SYSTEM, 320, undefined, {
            image: att.files,
            ...APP,
          });
        } else {
          // One picture: sent now, a screenshot, or the one this chat is about (the model said the
          // request replies to the last exchange, and that exchange used a picture).
          const image =
            screen ??
            (photoNow && att?.kind === 'image'
              ? att.file
              : d.follow && usedPicture
                ? usedPicture[0]
                : undefined);
          const notes = t.facts?.length ? memoryContext([], t.facts, 0, question) : '';
          const nothing = memory && !t.facts?.length ? NOTHING_KEPT : '';
          const about = label === 'do:help' ? aboutAppPart(STATE, 'both') : '';
          const prompt = `${careNoteAt(care, 'lead')}${noActionNote(refs, Date.now() + 5, false, pickedAction)}${about}${notes}${nothing}${image ? VIEW_ANSWER_LINE + PHOTO_CLUES_LINE : ''}${careNoteAt(care, 'last', question, { need, os: 'android' })}${answerNotes(question)}${questionLineOf(question, NOW, !!t.heard)}`;
          text = await ask(
            prompt,
            sys,
            400,
            history.length ? [...history] : undefined,
            image ? { image, ...APP } : undefined,
          );
          // The same closing line the app adds to a photo's answer (assistant.ts).
          if (image) {
            text = withLensOffer(question, text);
            usedPicture = [image];
          }
        }
        row.text.push(text.replace(/\s+/g, ' ').slice(0, 220));
        history.push([t.q, text, ...(view && !att?.kind ? [] : view ? [view] : [])] as Hist);
        previous = { q: t.q, a: text };
        row.miss.push(...check(t, label, args, text, memory));
        refs = addReferent(refs, {
          kind: view ? 'photo' : 'answer',
          at: Date.now() + i,
          gist: `asked "${t.q.slice(0, 40)}", got "${text.slice(0, 60)}"`,
        });
        continue;
      }
      // A tool or a lookup: the phone does it; the chat holds what it said.
      const done = label.startsWith('do:') ? 'Done.' : '(looked up)';
      history.push([t.q, done]);
      previous = { q: t.q, a: done };
      refs = addReferent(refs, {
        kind: label.replace('do:', ''),
        at: Date.now() + i,
        gist: actionGist(label.replace('do:', ''), `asked "${t.q.slice(0, 40)}", got "${done}"`),
      });
      row.miss.push(
        ...check(
          t,
          label,
          args,
          text,
          d.decision.kind === 'answer' ? !!d.decision.memory : undefined,
        ),
      );
    }
    return row;
  };

  const runs: Row[][] = [];
  for (let run = 0; run < rp.runs; run++) {
    rp.run = run;
    const rows: Row[] = [];
    for (const s of SCORED) {
      let r: Row;
      try {
        r = await runScenario(s);
      } catch (e) {
        // A pass the app did not recover from (it asks again leaner only where it has a retry):
        // the scenario misses, the bench goes on.
        if (!isContextFull(e)) throw e;
        r = {
          id: s.id,
          group: s.group,
          title: s.title,
          miss: ['context full'],
          got: [],
          sorted: [],
          text: [],
        };
      }
      if (rp.done(s.id)) rows.push(r);
    }
    runs.push(rows);
  }

  rp.finish(() => {
    const ok = (xs: Row[]) => xs.filter((x) => !x.miss.length).length;
    const per = runs.map(
      (rows) =>
        `${frac(ok(rows), rows.length)} (` +
        (Object.keys(GROUPS) as Group[])
          .map((g) => {
            const xs = rows.filter((x) => x.group === g);
            return `${g} ${frac(ok(xs), xs.length)}`;
          })
          .filter((l) => !/ 0\/0$/.test(l))
          .join(', ') +
        ')',
    );
    // One case in five is held out (replay.ts heldOut): never read for tuning, so its score says
    // whether a fix is general or fits the cases it was made from.
    const held = runs.map((rows) => {
      const h = rows.filter((x) => heldOut(x.id));
      return frac(ok(h), h.length);
    });
    return {
      line: `expect: ${per.join('; run 2 ')}; held out ${held.join(', ')}`,
      result: {
        misses: runs.flatMap((rows, i) =>
          rows
            .filter((x) => x.miss.length)
            .map((x) => ({
              run: i,
              id: x.id,
              got: x.got,
              sorted: x.sorted,
              miss: x.miss,
              text: x.text,
            })),
        ),
        rows: runs[0],
      },
    };
  });
});
