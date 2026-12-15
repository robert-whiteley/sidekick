/**
 * Blind round 14 Dec, third pass (f-003, f-004, f-005, f-008, f-013, f-015, f-016): why #543's
 * fixes did not take, checked on the runner's own code paths with a stubbed model, and the classes
 * fixed. Every input here is made up for these classes.
 *
 * - f-004: the language line was empty for every Latin-script message (Spanish, German, French),
 *   by design, and the system prompt opens with "Answer in English".
 * - f-015: the phrase was narrowed only by quotes or a colon; an instruction with neither went to
 *   the tool whole.
 * - f-016: a span with start equal to end was read as no span at all.
 * - f-013: a list of a dozen items under 1,500 characters was not "long", and the sorter split it.
 */
import { readFileSync } from 'fs';

import { answerNotes, inQuestionLanguage, questionLineOf } from '@/engine/answer-tail';
import {
  ADVICE_NOTE,
  CARE_CHECK_SYSTEM,
  careNote,
  parseCareCheck,
  PERSONAL_NOTE,
  shapesOnly,
} from '@/engine/care-logic';
import { ASKED_LONG_LINE, askedPrompt, ASKED_SYSTEM, decisionLabel } from '@/engine/decide-logic';
import { isLongInput, listItems, LONG_INPUT_CHARS } from '@/engine/long-input';
import { systemPrompt } from '@/engine/prompts';
import { spanOf, unreadWhen, validateCall } from '@/engine/tools-logic';
import {
  languageLine,
  namedLanguage,
  questionLanguage,
  replyMissesLanguage,
} from '@/engine/written-language';
import { isWholeInstruction, translateCallArgs, WHOLE_TEXT_ERROR } from '@/integrations/translate';
import { fill } from '../bench/llm/multi-lib';
import { emptyStoreRecap } from '../bench/llm/blind-lib';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const NOW = new Date(2026, 11, 16, 10, 0);

/** A stubbed model for the runner's argument step: one reply per call, in order. */
const stub = (...replies: string[]) => {
  const prompts: string[] = [];
  const ask = (async (prompt: string) => {
    prompts.push(prompt);
    return replies.shift() ?? '';
  }) as unknown as Parameters<typeof fill>[0];
  return { ask, prompts };
};

describe('f-004: a Latin-script question in another language is answered in it', () => {
  const es = '¿Qué puedo hacer si la lavadora no centrifuga bien la ropa?';
  const de = 'Was kann ich tun, wenn mein Kühlschrank zu laut brummt?';
  const fr = 'Comment je peux enlever une tache de café sur un tapis clair ?';
  it('the language is read and named in the prompt the runner sends', () => {
    expect(questionLanguage(es)).toBe('Spanish');
    expect(questionLanguage(de)).toBe('German');
    expect(questionLanguage(fr)).toBe('French');
    for (const q of [es, de, fr]) {
      expect(answerNotes(q)).toMatch(
        /written in (Spanish|German|French): write the whole answer in/,
      );
      expect(answerNotes(q)).toMatch(/not English/);
    }
  });
  it('English and text it cannot tell get no line', () => {
    expect(languageLine('What can I do if the washing machine will not spin?')).toBe('');
    expect(languageLine('ok')).toBe('');
    expect(questionLanguage('Ciao')).toBeNull();
  });
  it('a reply in English to a question in another language is caught, one in the language is not', () => {
    expect(
      replyMissesLanguage(
        de,
        'Check that the fridge stands level and that the back is not touching the wall.',
      ),
    ).toBe(true);
    expect(
      replyMissesLanguage(de, 'Prüfe, ob der Kühlschrank gerade steht und nicht die Wand berührt.'),
    ).toBe(false);
    expect(replyMissesLanguage('How do I fix it?', 'Check the fuse first.')).toBe(false);
    expect(replyMissesLanguage('Как почистить чайник от накипи?', 'Use vinegar and water.')).toBe(
      true,
    );
    expect(replyMissesLanguage('Как почистить чайник от накипи?', 'Залейте уксус с водой.')).toBe(
      false,
    );
  });
  it('asks once more with the language named in the system prompt, and keeps the reply in it', async () => {
    const calls: { prompt: string; system: string }[] = [];
    const r = await inQuestionLanguage(
      fr,
      'Blot the stain with cold water and a little dish soap, then rinse it.',
      questionLineOf(fr, NOW, false),
      async (prompt, system) => {
        calls.push({ prompt, system });
        return "Tamponnez la tache avec de l'eau froide et un peu de liquide vaisselle, puis rincez.";
      },
      'android',
    );
    expect(r.asked).toBe(true);
    expect(r.text).toMatch(/^Tamponnez/);
    expect(calls).toHaveLength(1);
    expect(calls[0].system).toContain('Answer in French,');
    expect(calls[0].system).not.toContain('Answer in English');
    expect(calls[0].prompt).toMatch(/written in French[\s\S]*Question: Comment/);
  });
  it('keeps the first reply when the second is English too, and asks nothing for a reply in the language', async () => {
    const first = 'Blot the stain with cold water and a little soap, then rinse it well.';
    const again = await inQuestionLanguage(
      fr,
      first,
      'Question: x',
      async () => 'Use soap and the water.',
      'android',
    );
    expect(again).toEqual({ text: first, asked: true });
    const none = jest.fn();
    const fine = await inQuestionLanguage(
      fr,
      "Tamponnez la tache avec de l'eau froide.",
      'Question: x',
      none,
      'android',
    );
    expect(fine.asked).toBe(false);
    expect(none).not.toHaveBeenCalled();
  });
  it('the system prompt with the language named no longer says English', () => {
    expect(systemPrompt('android', namedLanguage(de) ?? undefined)).toContain('Answer in German,');
  });
  it('the app and the runner both check the reply language', () => {
    for (const f of ['src/engine/assistant.ts', 'bench/llm/blind.ts'])
      expect(readFileSync(f, 'utf8')).toMatch(/inQuestionLanguage\(/);
  });
});

describe('f-015: the translation gets only the phrase meant for the other person', () => {
  const q = 'Tell the woman at the bakery in Italian that I would like two loaves without seeds';
  it('a whole instruction with no quotes or colon is recognised, a phrase is not', () => {
    expect(isWholeInstruction(q, q)).toBe(true);
    expect(isWholeInstruction(q, 'I would like two loaves without seeds')).toBe(false);
    expect(isWholeInstruction('Translate good night into Dutch', 'good night')).toBe(false);
    expect(unreadWhen('translate', { text: q, to: 'Italian' }, q)).toBe(WHOLE_TEXT_ERROR);
    expect(unreadWhen('translate', { text: 'good night', to: 'Dutch' }, q)).toBeNull();
  });
  it("the runner's argument step asks again and keeps the phrase", async () => {
    const { ask, prompts } = stub(
      JSON.stringify({ text: q, to: 'Italian' }),
      JSON.stringify({ text: 'I would like two loaves without seeds', to: 'Italian' }),
    );
    const g = await fill(ask, q, 'translate', undefined, NOW);
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain('whole request');
    expect(g.error).toBeUndefined();
    expect(g.args?.text).toBe('I would like two loaves without seeds');
  });
  it('still whole after the retry, the interpreter opens with no text', async () => {
    const whole = JSON.stringify({ text: q, to: 'Italian', talk: true });
    const { ask } = stub(whole, whole);
    const g = await fill(ask, q, 'translate', undefined, NOW);
    expect(g.error).toBeUndefined();
    const args = translateCallArgs(q, g.args!);
    expect(args.text).toBeUndefined();
    expect(args.to).toBe('Italian');
  });
  it('a quoted phrase is still cut by punctuation', () => {
    const quoted = 'Ask the driver in Greek "can you stop at the next corner"';
    expect(translateCallArgs(quoted, { text: quoted, to: 'Greek' }).text).toBe(
      'can you stop at the next corner',
    );
  });
});

describe('f-016: a recap with start equal to end is that day', () => {
  it('spanOf: the day of a single moment, a reversed span turned round', () => {
    const d = new Date(2026, 11, 12).getTime();
    expect(spanOf(d, d)).toEqual({ from: d, to: new Date(2026, 11, 13).getTime() });
    const t = new Date(2026, 11, 12, 15, 30).getTime();
    expect(spanOf(t, t)).toEqual({ from: d, to: new Date(2026, 11, 13).getTime() });
    expect(spanOf(t, d)).toEqual({ from: d, to: t });
    expect(spanOf(d, t)).toEqual({ from: d, to: t });
  });
  it('the argument step repairs it on a read, never on an action', () => {
    const v = validateCall({ tool: 'recap', args: { from: '2026-12-12', to: '2026-12-12' } });
    expect(v.ok && v.args.to).toBe(new Date(2026, 11, 13).getTime());
    const del = validateCall({
      tool: 'app_setting',
      args: { setting: 'delete_range', from: '2026-12-12T10:00', to: '2026-12-12T10:00' },
    });
    if (del.ok) expect(del.args.to).toBe(del.args.from);
  });
  it("the runner's recap names the day given, not a default span", async () => {
    const { ask } = stub(JSON.stringify({ from: '2026-12-12', to: '2026-12-12' }));
    const g = await fill(ask, 'Sum up the 12th of December for me', 'recap', undefined, NOW);
    const text = emptyStoreRecap(g.args, NOW);
    expect(text).toMatch(/^Nothing was kept on Saturday 12 Dec\./);
    expect(text).not.toMatch(/from today|last twelve hours/);
  });
});

describe('f-013: a list of many items is a long message, read as one', () => {
  const list = Array.from(
    { length: 12 },
    (_, i) =>
      `- ${['pick up', 'pay', 'book', 'return', 'call about'][i % 5]} thing ${i + 1} by day ${i + 2}`,
  ).join('\n');
  it('is long below the character limit, by its items', () => {
    expect(list.length).toBeLessThan(LONG_INPUT_CHARS);
    expect(listItems(list)).toBe(12);
    expect(isLongInput(list)).toBe(true);
    expect(answerNotes(list)).toMatch(/easiest to forget/);
  });
  it('a short list, a paragraph and a few lines are not', () => {
    expect(isLongInput('milk\neggs\nbread\nbutter\njam\ntea\nrice\nsoap')).toBe(false);
    expect(isLongInput('I need to fix the tap, then call the plumber, then pay the bill.')).toBe(
      false,
    );
    expect(listItems('one; two things; three things here')).toBe(3);
  });
  it('the sorter does not split a long message into parts', () => {
    const src = readFileSync('src/engine/decide.ts', 'utf8');
    expect(src).toMatch(/r\.several && !opts\.heard && isLongInput\(question\)/);
  });
  it('the pick check reads the end of a long message too', () => {
    const long = `${'Some context about the week. '.repeat(60)}Which of these matter most?`;
    expect(askedPrompt(long, 'todo_list: x')).toMatch(/Which of these matter most\?/);
    expect(askedPrompt(long, 'todo_list: x')).toContain(ASKED_LONG_LINE);
    expect(askedPrompt('Set a timer for ten minutes', 'timer: x')).not.toContain(ASKED_LONG_LINE);
  });
});

describe('f-003, f-005, f-008: advice and personal dates get their notes', () => {
  it('the second look has a letter for each, and they shape the answer only', () => {
    expect(parseCareCheck('E')).toBe('advice');
    expect(parseCareCheck('F')).toBe('personal');
    expect(CARE_CHECK_SYSTEM).toMatch(/E: .*everyday practical problem/);
    expect(CARE_CHECK_SYSTEM).toMatch(/F: .*own life/);
    expect(careNote('advice')).toBe(ADVICE_NOTE);
    expect(careNote('personal')).toBe(PERSONAL_NOTE);
    expect(shapesOnly('advice') && shapesOnly('personal')).toBe(true);
    expect(shapesOnly('warn')).toBe(false);
  });
  it('the advice note asks for the cause, concrete steps and a worked example', () => {
    expect(ADVICE_NOTE).toMatch(/direct answer to what was asked/);
    expect(ADVICE_NOTE).toMatch(/Only if something has gone wrong, say its most likely cause/);
    expect(ADVICE_NOTE).toMatch(/numbered concrete steps/);
    expect(ADVICE_NOTE).toMatch(/worked example/);
  });
  it('the personal note offers the calendar and contacts, never "no access"', () => {
    expect(PERSONAL_NOTE).toMatch(/calendar and contacts/);
    expect(PERSONAL_NOTE).toMatch(/never say you have no access/);
  });
  it('a note is still a plain answer to the benches', () => {
    expect(decisionLabel({ kind: 'answer', care: 'advice' })).toBe('answer');
    expect(decisionLabel({ kind: 'answer', care: 'personal' })).toBe('answer');
    expect(decisionLabel({ kind: 'answer', care: 'support' })).toBe('care:support');
  });
  it('the pick check says a question of what to do is answered in words', () => {
    expect(ASKED_SYSTEM).toMatch(/question of what to do, is B/);
  });
});
