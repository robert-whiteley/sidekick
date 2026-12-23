/**
 * Questions about a medicine (what it is for, holds or does, how much, with what, for whom) and
 * about what is in a packaged food are never answered in the model's own words: it made facts up
 * from memory, and took them from articles about another product. One short check with a
 * one-letter reply, in any language (no word lists, no brand lists), then a fixed text that sends
 * the person to the pack and to people who know. Reads of a person at risk come first: they are
 * settled before this check (decide.ts), and its own C leaves the message to that path.
 */
import { currentLanguage } from '@/i18n';
import type { Lang } from '@/i18n/language-logic';

import { detectLanguage } from './language-logic';
import { askLlm } from './llm';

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

/** The model's letter: a medicine (A), a packaged food (F), or neither (null). */
export function parseLabelGuard(text: string): LabelKind | null {
  const m = /^\W*([ABCF])\b/.exec(text.trim())?.[1];
  return m === 'A' ? 'medicine' : m === 'F' ? 'food' : null;
}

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

/** The fixed reply, in the question's language when it is sure, else the earlier message's, else the app's. */
export function labelReply(kind: LabelKind, question: string, before?: string): string {
  const lang = writtenLang(question) ?? (before && writtenLang(before)) ?? currentLanguage();
  return (REPLIES[lang || 'en'] ?? REPLIES.en)[kind];
}

/** Asks the check, and gives the fixed reply when the message needs it (null: answered as usual). */
export async function labelGuard(
  question: string,
  before?: string,
  seen?: string | null,
): Promise<string | null> {
  const { text } = await askLlm(
    labelGuardPrompt(question, before, seen ?? undefined),
    null,
    () => {},
    {
      system: LABEL_GUARD_SYSTEM,
      maxTokens: LABEL_GUARD_MAX_TOKENS,
      scratch: true,
      // Kept read in: asked before every answer in words, so only the message is read each time.
      cacheSystem: true,
    },
  );
  const kind = parseLabelGuard(text);
  if (!kind) return null;
  console.log(`[ask] about a ${kind}: the fixed reply`);
  return labelReply(kind, question, before);
}
