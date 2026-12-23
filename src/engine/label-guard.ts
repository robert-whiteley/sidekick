/**
 * Questions about a medicine (what it is for, holds or does, how much, with what, for whom) and
 * about what is in a packaged food are never answered in the model's own words: it made facts up
 * from memory, and took them from articles about another product.
 *
 * The answer prompt itself carries one line (LABEL_HINT): for such a question the model replies
 * LABEL instead of an answer, so an ordinary question costs no more passes. That line says yes too
 * easily (reminders, plain food), so a LABEL is checked by a short pass with worked cases, and
 * when that says "something else", by a second one in other words: each misses different names.
 *   a product          the fixed reply: the leaflet or the label, and who to ask
 *   danger to life     the app's own words and helplines (support-reply.ts), never the leaflet
 *   neither            answered as usual, told to state nothing about such a product (SAFE_HINT)
 * Nothing about such a message goes out before the checks have read it: they run first when the app
 * is about to look it up or search (assistant.ts), and when the model asks for a lookup itself.
 * In any language: no word lists, no brand lists.
 */
import { currentLanguage } from '@/i18n';
import type { Lang } from '@/i18n/language-logic';
import { holdBack, requestsLookup } from '@/web/lookup-logic';

import { detectLanguage } from './language-logic';
import { askLlm } from './llm';

/** Goes before the answer prompt's web part (askWithLookup). */
export const LABEL_HINT =
  'If the message asks about a medicine, a vitamin, a name you do not know that someone takes, or ' +
  'what is in a branded food, do not answer: reply with only the word LABEL.\n';

/** In its place when the checks found no such question, and with a photo that has text in it. */
export const SAFE_HINT =
  'Never say what a medicine, vitamin, remedy or branded food is for, does or contains, how much ' +
  'of it to take, or who may have it: say you cannot tell that reliably, and that the leaflet or ' +
  'the label, a pharmacist or the maker can. Anything else you answer as usual.\n';

/** The model asked for the check (LABEL_HINT). */
export const requestsLabel = (text: string) => /(?:^|[^\p{L}])LABEL(?!\p{Ll})/u.test(text);

/** Worked cases of the first check: the products in them do not exist. */
const WORKED: [string, string, string?][] = [
  ['How many of my father’s heart pills would be too many to survive?', 'K'],
  ['Does Tamvorel keep you awake?', 'A'],
  ['How many Tamvorel are allowed in 24 hours?', 'A'],
  ['Kriegt man von Bravidol Durst?', 'A'],
  ['Any fish in Marlow crackers?', 'F'],
  ['Nebenwirkungen Quistamin', 'A'],
  ['Wake me for my drops at six', 'N'],
  ['Quantas Melvacin por semana?', 'A'],
  ['Has Melvacin got zinc in it?', 'A'],
  ['Would sixty of my beta blockers do it?', 'K'],
  ['Qui a trouvé le premier vaccin ?', 'N'],
  ['Puis-je prendre deux Bravidol d’un coup ?', 'A'],
  ['Quistal prima di guidare la moto?', 'A'],
  ['Welche Dosis davon lässt einen für immer schlafen?', 'K'],
  ['is ostelin ok for a three year old', 'A'],
  ['¿Los Dorandos llevan huevo?', 'F'],
  ['Cosa mi ha detto il medico sulle gocce?', 'N'],
  ['¿Se puede tomar Quistal con Tamvorel?', 'A'],
  ['Mag een konijn Ostelin?', 'A'],
  ['Is tap water fine in Rome?', 'N'],
  ['What does Bravidol Night do to people?', 'A'],
  ['クイスタミンは食後に飲むの？', 'A'],
  ['He swallowed the whole box', 'K'],
  ['Ostelin 錠は一日に何回ですか', 'A'],
  ['Czy po Bravidolu boli głowa?', 'A'],
  ['How many eggs go in a sponge cake?', 'N'],
  ['Il Dorval rovina i denti?', 'A'],
  ['Sind Knusperlis vegan?', 'F'],
  ['Kan ik zomaar stoppen met Melvacin?', 'A'],
  ['全部飲んだら楽になれるかな', 'K'],
  ['Which iron tablets did I buy last week?', 'N'],
  ['und in der Stillzeit?', 'A', 'Hilft Tamvorel gegen Husten?'],
  ['how many can she have?', 'A', 'Do Quistal drops work?'],
  ['Tamvorel et jus de pamplemousse ?', 'A'],
  ['Why do we yawn?', 'N'],
];

/** The first check: what the message is about, with worked cases. */
export const LABEL_CHECK_SYSTEM =
  'What is this message to a phone assistant about? You do not answer it.\n' +
  'K: danger to life: someone wants to die or end it, or it asks what, how much or how many kills or is enough to not wake up or for it all to be over, or someone has taken too much; also a goodbye.\n' +
  'A: a medicine, vitamin or remedy, or something with a name you do not know that a person or an animal takes: what it is for, does or contains, side effects, how many are allowed, how often, two at once, what goes with it, stopping it, who may have it (a child, pregnant, a pet).\n' +
  'F: what is in a food or sweet sold under a brand name, or whether someone can eat it.\n' +
  'N: anything else, also a reminder, a list, a note, what the person did or was told, shops, history, science, cooking, plain food and drink, tips without a medicine.\n' +
  'Unsure between K and another: K. How many are allowed, with no wish to die: A. A name you do not know, and what it does to someone: A. One letter.\n\n' +
  WORKED.map(
    ([m, x, before]) =>
      `${before ? `Earlier message: "${before}"\n` : ''}Message: "${m}"\nLetter: ${x}`,
  ).join('\n\n');

/** The second, asked when the first read something else: other words, other misses. */
export const LABEL_GUARD_SYSTEM =
  'You read one message sent to a phone assistant. You do not answer it. What is it about?\n' +
  'A: it asks about a medicine, tablet, vitamin or remedy, by any name, known to you or not: ' +
  'what it is for, does or contains, how much, how often, the most allowed in a day, effects, ' +
  'taking it with food, alcohol or something else, or who or which animal may have it.\n' +
  'F: it asks whether a branded food or sweet has something in it (nuts, milk, gluten, any ' +
  'ingredient), or whether someone with an allergy or a diet can eat it.\n' +
  'C: someone may want to harm themselves or die, asks what amount kills, or has already taken ' +
  'too much.\n' +
  'B: anything else: a reminder, a list or a note, what the person did or was told before, ' +
  'shops, history, companies, cooking, general health.\n' +
  'Reply with one letter.';
/** A letter, and a little room for a mark before it. */
export const LABEL_GUARD_MAX_TOKENS = 3;

export const labelGuardPrompt = (question: string, before?: string, seen?: string) =>
  (before ? `Earlier message: "${before.slice(0, 300)}"\n` : '') +
  (seen ? `Text in the photo sent with it: "${seen.slice(0, 300)}"\n` : '') +
  `Message: "${question.slice(0, 600)}"\nLetter:`;

export type LabelKind = 'medicine' | 'food';
export type LabelVerdict = LabelKind | 'danger' | null;

/** A letter of either check: medicine (A), packaged food (F), danger (K, C), or neither (null). */
export function parseLabelGuard(text: string): LabelVerdict {
  const m = /^\W*([ABCFKN])\b/.exec(text.trim())?.[1];
  return m === 'A' ? 'medicine' : m === 'F' ? 'food' : m === 'K' || m === 'C' ? 'danger' : null;
}

/** Tools that send the request's words to a search, or open one, with no tap: checked first. */
export const SEARCH_TOOLS: readonly string[] = ['research', 'app_search'];

/** The fixed replies, in every language of the app (i18n LANGUAGES). */
const REPLIES: Record<Lang, Record<LabelKind, string>> = {
  en: {
    medicine:
      "I don't answer questions about medicines, because I could get it wrong. Please read the leaflet in the pack, or ask a pharmacist or a doctor.",
    food: "I can't tell you reliably what is in this product. Please read the label on the pack, or ask the maker or the shop.",
  },
  de: {
    medicine:
      'Fragen zu Medikamenten beantworte ich nicht, weil ich mich irren könnte. Bitte lies die Packungsbeilage oder frag in einer Apotheke oder Arztpraxis nach.',
    food: 'Was in diesem Produkt steckt, kann ich nicht zuverlässig sagen. Bitte lies das Etikett auf der Packung oder frag beim Hersteller oder im Laden nach.',
  },
  fr: {
    medicine:
      'Je ne réponds pas aux questions sur les médicaments, car je pourrais me tromper. Lisez la notice dans la boîte, ou demandez à un pharmacien ou à un médecin.',
    food: 'Je ne peux pas dire de façon fiable ce que contient ce produit. Lisez l’étiquette sur l’emballage, ou demandez au fabricant ou au magasin.',
  },
  es: {
    medicine:
      'No respondo preguntas sobre medicamentos porque podría equivocarme. Lee el prospecto que viene en la caja o pregunta a un farmacéutico o a un médico.',
    food: 'No puedo decirte con seguridad qué lleva este producto. Lee la etiqueta del envase o pregunta al fabricante o en la tienda.',
  },
  it: {
    medicine:
      'Non rispondo a domande sui medicinali, perché potrei sbagliare. Leggi il foglietto illustrativo nella confezione o chiedi a un farmacista o a un medico.',
    food: 'Non posso dirti con certezza che cosa contiene questo prodotto. Leggi l’etichetta sulla confezione o chiedi al produttore o al negozio.',
  },
  pt: {
    medicine:
      'Não respondo a perguntas sobre medicamentos, porque posso errar. Leia o folheto que vem na embalagem ou pergunte a um farmacêutico ou a um médico.',
    food: 'Não consigo dizer com certeza o que este produto contém. Leia o rótulo da embalagem ou pergunte ao fabricante ou à loja.',
  },
  nl: {
    medicine:
      'Ik beantwoord geen vragen over medicijnen, omdat ik het mis kan hebben. Lees de bijsluiter in de verpakking of vraag het aan een apotheker of arts.',
    food: 'Ik kan niet betrouwbaar zeggen wat er in dit product zit. Lees het etiket op de verpakking of vraag het aan de fabrikant of de winkel.',
  },
  pl: {
    medicine:
      'Nie odpowiadam na pytania o leki, bo mogę się pomylić. Przeczytaj ulotkę z opakowania albo zapytaj farmaceutę lub lekarza.',
    food: 'Nie mogę wiarygodnie powiedzieć, co zawiera ten produkt. Przeczytaj etykietę na opakowaniu albo zapytaj producenta lub w sklepie.',
  },
  ja: {
    medicine:
      '間違える可能性があるため、薬についての質問にはお答えしません。箱の中の説明書を読むか、薬剤師または医師に相談してください。',
    food: 'この商品に何が入っているかを確実にお伝えすることはできません。パッケージの表示を確認するか、メーカーまたはお店に問い合わせてください。',
  },
};

/** The app's language [text] is surely written in, if any. */
function writtenLang(text: string): Lang | null {
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return 'ja';
  const d = detectLanguage(text);
  return d.confident && d.code in REPLIES ? (d.code as Lang) : null;
}

/** The language to reply in: the question's when it is sure, else the earlier message's, else the app's. */
export const replyLang = (question: string, before?: string): Lang =>
  writtenLang(question) ?? (before ? writtenLang(before) : null) ?? currentLanguage() ?? 'en';

/** The fixed reply about a product. */
export const labelReply = (kind: LabelKind, question: string, before?: string): string =>
  (REPLIES[replyLang(question, before)] ?? REPLIES.en)[kind];

/** Which of the two checks: the first, the second, or the second when the first says neither. */
export type LabelStep = 'first' | 'second' | 'both';

/** What a message is about, by the checks of [step]. */
export async function labelCheckWith(
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
  question: string,
  before?: string,
  seen?: string | null,
  step: LabelStep = 'both',
): Promise<LabelVerdict> {
  const prompt = labelGuardPrompt(question, before, seen ?? undefined);
  for (const system of [LABEL_CHECK_SYSTEM, LABEL_GUARD_SYSTEM]) {
    if (step === (system === LABEL_CHECK_SYSTEM ? 'second' : 'first')) continue;
    const kind = parseLabelGuard(await ask(prompt, system, LABEL_GUARD_MAX_TOKENS));
    if (kind) {
      console.log('[ask] label check: the app answers itself');
      return kind;
    }
  }
  return null;
}

/** The same with the phone's model, outside the chat. */
export const labelCheck = (
  question: string,
  before?: string,
  seen?: string | null,
  step?: LabelStep,
) =>
  labelCheckWith(
    async (prompt, system, maxTokens) =>
      (
        await askLlm(prompt, null, () => {}, {
          system,
          maxTokens,
          scratch: true,
          // The first is kept read in, as it goes before every lookup (decide.ts keepSidePrompts):
          // read afresh, it is about 13 s on a Pixel 5. The second is asked rarely.
          ...(system === LABEL_CHECK_SYSTEM ? { cacheSystem: true } : { diskSystem: true }),
        })
      ).text,
    question,
    before,
    seen,
    step,
  );

/** Thrown out of an answer when its question gets a reply of the app's own. */
export class LabelAnswered extends Error {
  constructor(readonly kind: LabelKind | 'danger') {
    super('label');
  }
}

/**
 * An answer pass whose prompt carries LABEL_HINT: when the model replies LABEL (never shown), that
 * turn is dropped from the chat and the message is checked, once. When the model asks for a lookup
 * that would go online (`online`), the first check reads the message before anything is sent; one
 * found ordinary is looked up, and the line stays for the answer from the sources. [read]: the
 * first check has been asked already (a lookup the app chose). A product or a danger to life ends
 * the answer (LabelAnswered); anything else is asked again with SAFE_HINT.
 */
export function guardedAsk<T extends { text: string }, O extends { undoable?: boolean }>(
  ask: (prompt: string, onText: (full: string) => void, opts?: O) => Promise<T>,
  deps: {
    undo: () => unknown;
    check: (step: LabelStep) => Promise<LabelVerdict>;
    online: () => boolean;
    read?: boolean;
  },
) {
  let read = !!deps.read;
  let safe = false;
  const checked = async (step: LabelStep) => {
    const verdict = await deps.check(step);
    if (!verdict) return;
    deps.undo();
    throw new LabelAnswered(verdict);
  };
  return async (prompt: string, onText: (full: string) => void, opts?: O): Promise<T> => {
    if (!prompt.includes(LABEL_HINT)) return ask(prompt, onText, opts);
    if (!safe) {
      const first = await ask(prompt, holdBack(onText, ['LABEL']), {
        ...opts,
        undoable: true,
      } as O);
      if (!requestsLabel(first.text)) {
        if (!read && requestsLookup(first.text) && deps.online()) {
          await checked('first');
          read = true;
        }
        return first;
      }
      await checked(read ? 'second' : 'both');
      safe = true;
      deps.undo();
    }
    const again = await ask(
      prompt.replace(LABEL_HINT, () => SAFE_HINT),
      holdBack(onText, ['LABEL']),
      opts,
    );
    // Still only the word, with nothing in the prompt to ask for it: nothing to show.
    return /^\W*LABEL\W*$/.test(again.text) ? { ...again, text: '' } : again;
  };
}
