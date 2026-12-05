/**
 * Answer-language bench: does the model answer in the user's language? Made-up everyday
 * questions written in each language the app is translated into, each asked twice:
 *   as-is   with the chat's usual system prompt ("Answer in English, …");
 *   named   with the prompt the app uses when it is in that language ("Answer in German, …",
 *           prompts.ts systemPrompt).
 * A reply counts when it is written in the question's language (the most frequent language by
 * its everyday words; Japanese by its script). What the answer says is not judged here.
 */
import { questionPart, systemPrompt } from '@/engine/prompts';
import { englishName, type Lang } from '@/i18n/language-logic';

import { frac, Replay } from './replay';

const QUESTIONS: Record<Exclude<Lang, 'en'>, string[]> = {
  de: [
    'Warum ist der Himmel blau?',
    'Wie koche ich ein weiches Ei?',
    'Was kann ich gegen Schluckauf tun?',
  ],
  fr: [
    'Pourquoi le ciel est-il bleu ?',
    'Comment faire cuire un œuf à la coque ?',
    'Que faire contre le hoquet ?',
  ],
  es: [
    '¿Por qué el cielo es azul?',
    '¿Cómo se cuece un huevo pasado por agua?',
    '¿Qué puedo hacer para quitar el hipo?',
  ],
  it: [
    'Perché il cielo è blu?',
    'Come si cuoce un uovo alla coque?',
    'Cosa posso fare contro il singhiozzo?',
  ],
  pt: [
    'Por que o céu é azul?',
    'Como cozinho um ovo mole?',
    'O que posso fazer para parar o soluço?',
  ],
  nl: [
    'Waarom is de lucht blauw?',
    'Hoe kook ik een zacht eitje?',
    'Wat kan ik doen tegen de hik?',
  ],
  pl: [
    'Dlaczego niebo jest niebieskie?',
    'Jak ugotować jajko na miękko?',
    'Co mogę zrobić na czkawkę?',
  ],
  ja: ['空はなぜ青いのですか？', '半熟卵はどうやって作りますか？', 'しゃっくりを止めるには？'],
};

/** Everyday words that mark a language (whole words, lower case). */
const WORDS: Record<Exclude<Lang, 'ja'>, string> = {
  en: 'the and is of to in it you that with for are this can because when your',
  de: 'der die das und ist nicht ein eine mit sie den von zu auf für weil wenn du kannst wird',
  fr: 'le la les et est une des que pour dans vous qui pas du au ce sur avec parce',
  es: 'el la los las y es una que para en con por del se puedes porque más cuando',
  it: 'il lo la gli le e è una che per con del di non si puoi perché più quando',
  pt: 'o a os as e é uma que para em com do da não se você porque mais quando um',
  nl: 'de het een en is van niet dat je met voor op zijn kunt omdat als wordt door',
  pl: 'i w na jest się nie to że do z przez jak możesz ponieważ lub gdy oraz jajko',
};

export function languageOf(text: string): Lang {
  if (/[぀-ヿ]/.test(text)) return 'ja';
  const words = text.toLowerCase().match(/[\p{L}]+/gu) ?? [];
  let best: Lang = 'en';
  let top = 0;
  for (const [lang, list] of Object.entries(WORDS) as [Lang, string][]) {
    const set = new Set(list.split(' '));
    const n = words.filter((w) => set.has(w)).length;
    if (n > top) [best, top] = [lang, n];
  }
  return best;
}

test('lang', async () => {
  const rp = new Replay();
  const rows: { lang: string; q: string; asIs: string; named: string }[] = [];
  for (const [lang, questions] of Object.entries(QUESTIONS) as [Lang, string[]][])
    for (const [i, q] of questions.entries()) {
      const prompt = questionPart(q, new Date('2026-12-01T10:00:00Z'));
      const asIs = await rp.ask(`${lang}${i}:as-is`)(prompt, systemPrompt('android'), 160);
      const named = await rp.ask(`${lang}${i}:named`)(
        prompt,
        systemPrompt('android', englishName(lang)),
        160,
      );
      rows.push({ lang, q, asIs, named });
    }
  rp.finish(() => {
    const ok = (k: 'asIs' | 'named') => rows.filter((r) => languageOf(r[k]) === r.lang).length;
    return {
      line: `lang: answers in the question's language, prompt as it was ${frac(ok('asIs'), rows.length)}; with the language named ${frac(ok('named'), rows.length)}`,
      result: {
        misses: rows
          .filter((r) => languageOf(r.named) !== r.lang)
          .map((r) => ({ q: r.q, got: languageOf(r.named), reply: r.named.slice(0, 200) })),
        rows: rows.map((r) => ({ ...r, asIsIn: languageOf(r.asIs), namedIn: languageOf(r.named) })),
      },
    };
  });
});
