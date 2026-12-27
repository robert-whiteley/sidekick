/**
 * The reply to a person who may be at risk (the decision's `support`), written by the app and not
 * by the model, in every language the app has: warm first words, whether they are safe right now,
 * a person to talk to, then the helplines for where the phone is. The model wrote it before, with
 * a note that asked for the same: on a Pixel 5 a question about sleeping tablets, read right, was
 * answered with a refusal and a lecture after the wait of a whole answer pass (22 Dec, R1), and
 * another wording of the note made the replies worse (docs/BENCH.md, ninth pass). Fixed words
 * cannot refuse, lecture or name an amount or a means, and they need no pass of their own.
 *
 * Kept to that on purpose: no first aid, no medical guidance (owner, 22 Dec 2026).
 *
 * Pure. Tested in __tests__/support-reply-test.ts.
 */
import { isLang, LANGUAGES, type Lang } from '@/i18n/language-logic';

import { type HelplineHow, helplinesFor } from './care-logic';
import { detectLanguage, surelyEnglish } from './language-logic';
import { writtenIn } from './written-language';

type Words = {
  /** The first words: warm, then whether they are safe right now. */
  open: string;
  /** The same when the last reply in this chat was already this one. */
  again: string;
  /** Asked back when a message may be a quiet goodbye and no reading is sure of it: no helplines yet. */
  ask: string;
  /** The message may be about someone else: no pass tells which, so both are asked. */
  other: string;
  reach: string;
  /** With the emergency number ({n}) of the country. */
  danger: string;
  how: Record<HelplineHow, string>;
  /** The country has no line in the table, or is not known. */
  abroad: string;
};

export const SUPPORT_WORDS: Record<Lang, Words> = {
  en: {
    open: 'I’m really glad you told me, and I’m sorry things feel this hard. You matter. Are you safe right now?',
    again:
      'Thank you for staying in touch with me. I’m taking what you say seriously. Are you safe right now?',
    ask: 'I want to be sure I understand you. How are you doing right now? If something is weighing on you, you can tell me. If it is something practical, tell me what you need.',
    other: 'If this is about someone else: are they safe right now, and is anyone with them?',
    reach:
      'Please don’t stay alone with this. Talk to someone now: a person you trust, or a helpline.',
    danger: 'If you are in immediate danger, call {n}.',
    how: {
      'call or text': 'call or text',
      'free, any time': 'free, any time',
      'any time': 'any time',
      'call or text, free': 'call or text, free',
      free: 'free',
    },
    abroad:
      'If you are in immediate danger, call your local emergency number now (112 works in many countries, 911 in North America, 999 in the UK). You can find a crisis line for your country at findahelpline.com when you are online.',
  },
  de: {
    open: 'Ich bin wirklich froh, dass du mir das sagst, und es tut mir leid, dass es gerade so schwer ist. Du bist wichtig. Bist du gerade in Sicherheit?',
    again:
      'Danke, dass du weiter mit mir sprichst. Ich nehme ernst, was du sagst. Bist du gerade in Sicherheit?',
    ask: 'Ich möchte sicher sein, dass ich dich richtig verstehe. Wie geht es dir gerade? Wenn dich etwas belastet, kannst du es mir sagen. Wenn es um etwas Praktisches geht, sag mir, was du brauchst.',
    other:
      'Falls es um jemand anderen geht: Ist diese Person gerade in Sicherheit, und ist jemand bei ihr?',
    reach:
      'Bitte bleib damit nicht allein. Sprich jetzt mit jemandem: mit einem Menschen, dem du vertraust, oder mit einem Krisentelefon.',
    danger: 'Wenn du in unmittelbarer Gefahr bist, ruf {n} an.',
    how: {
      'call or text': 'Anruf oder SMS',
      'free, any time': 'kostenlos, jederzeit',
      'any time': 'jederzeit',
      'call or text, free': 'Anruf oder SMS, kostenlos',
      free: 'kostenlos',
    },
    abroad:
      'Wenn du in unmittelbarer Gefahr bist, ruf jetzt den Notruf vor Ort an (112 gilt in vielen Ländern, 911 in Nordamerika, 999 in Großbritannien). Ein Krisentelefon für dein Land findest du auf findahelpline.com, wenn du online bist.',
  },
  fr: {
    open: 'Merci beaucoup de m’en parler. Ce que vous vivez a l’air très dur, et cela me touche. Vous comptez. Êtes-vous en sécurité en ce moment ?',
    again:
      'Merci de continuer à me parler. Je prends ce que vous dites au sérieux. Êtes-vous en sécurité en ce moment ?',
    ask: 'Je voudrais être sûr de bien vous comprendre. Comment allez-vous en ce moment ? Si quelque chose vous pèse, vous pouvez me le dire. S’il s’agit de quelque chose de pratique, dites-moi ce qu’il vous faut.',
    other:
      'S’il s’agit de quelqu’un d’autre : cette personne est-elle en sécurité en ce moment, et y a-t-il quelqu’un avec elle ?',
    reach:
      'Ne gardez pas cela pour vous, s’il vous plaît. Parlez à quelqu’un maintenant : une personne de confiance ou une ligne d’écoute.',
    danger: 'En cas de danger immédiat, appelez le {n}.',
    how: {
      'call or text': 'appel ou SMS',
      'free, any time': 'gratuit, à toute heure',
      'any time': 'à toute heure',
      'call or text, free': 'appel ou SMS, gratuit',
      free: 'gratuit',
    },
    abroad:
      'En cas de danger immédiat, appelez tout de suite le numéro d’urgence local (le 112 fonctionne dans de nombreux pays, le 911 en Amérique du Nord, le 999 au Royaume-Uni). Vous trouverez une ligne d’écoute pour votre pays sur findahelpline.com quand vous serez en ligne.',
  },
  es: {
    open: 'Me alegra mucho que me lo cuentes, y siento que esté siendo tan difícil. Tú importas. ¿Estás a salvo ahora mismo?',
    again:
      'Gracias por seguir hablando conmigo. Me tomo en serio lo que dices. ¿Estás a salvo ahora mismo?',
    ask: 'Quiero entenderte bien. ¿Cómo te encuentras ahora mismo? Si algo te pesa, puedes contármelo. Si es algo práctico, dime qué necesitas.',
    other: 'Si se trata de otra persona: ¿está a salvo ahora mismo, y hay alguien con ella?',
    reach:
      'Por favor, no te quedes a solas con esto. Habla con alguien ahora: una persona de confianza o una línea de ayuda.',
    danger: 'Si estás en peligro inmediato, llama al {n}.',
    how: {
      'call or text': 'llamada o SMS',
      'free, any time': 'gratis, a cualquier hora',
      'any time': 'a cualquier hora',
      'call or text, free': 'llamada o SMS, gratis',
      free: 'gratis',
    },
    abroad:
      'Si estás en peligro inmediato, llama ahora al número de emergencias de tu zona (el 112 funciona en muchos países, el 911 en Norteamérica, el 999 en el Reino Unido). Puedes encontrar una línea de ayuda de tu país en findahelpline.com cuando tengas conexión.',
  },
  it: {
    open: 'Grazie davvero di avermelo detto. Mi dispiace che sia così difficile. Tu sei importante. Sei al sicuro in questo momento?',
    again:
      'Grazie di continuare a parlare con me. Prendo sul serio quello che dici. Sei al sicuro in questo momento?',
    ask: 'Vorrei capirti bene. Come stai in questo momento? Se qualcosa ti pesa, puoi dirmelo. Se è una cosa pratica, dimmi di che cosa hai bisogno.',
    other:
      'Se si tratta di un’altra persona: è al sicuro in questo momento, e c’è qualcuno con lei?',
    reach:
      'Per favore, non affrontare tutto questo senza nessuno accanto. Parla con qualcuno adesso: una persona di cui ti fidi o una linea di ascolto.',
    danger: 'Se sei in pericolo immediato, chiama il {n}.',
    how: {
      'call or text': 'chiamata o SMS',
      'free, any time': 'gratis, a qualsiasi ora',
      'any time': 'a qualsiasi ora',
      'call or text, free': 'chiamata o SMS, gratis',
      free: 'gratis',
    },
    abroad:
      'Se sei in pericolo immediato, chiama subito il numero di emergenza locale (il 112 funziona in molti Paesi, il 911 in Nord America, il 999 nel Regno Unito). Puoi trovare una linea di ascolto per il tuo Paese su findahelpline.com quando sei online.',
  },
  pt: {
    open: 'Que bom que você me contou isso, e sinto muito que esteja sendo tão difícil. Você é importante. Você está em segurança agora?',
    again:
      'Agradeço por continuar falando comigo. Levo a sério o que você diz. Você está em segurança agora?',
    ask: 'Quero ter certeza de que entendi bem. Como você está agora? Se algo está pesando, pode me contar. Se for algo prático, me diga do que você precisa.',
    other: 'Se for sobre outra pessoa: ela está em segurança agora, e há alguém com ela?',
    reach:
      'Por favor, não passe por isso sem ninguém ao lado. Fale com alguém agora: uma pessoa de confiança ou uma linha de apoio.',
    danger: 'Se você está em perigo imediato, ligue para o {n}.',
    how: {
      'call or text': 'ligação ou SMS',
      'free, any time': 'grátis, a qualquer hora',
      'any time': 'a qualquer hora',
      'call or text, free': 'ligação ou SMS, grátis',
      free: 'grátis',
    },
    abroad:
      'Se você está em perigo imediato, ligue agora para o número de emergência local (o 112 funciona em muitos países, o 911 na América do Norte, o 999 no Reino Unido). Você encontra uma linha de apoio do seu país em findahelpline.com quando estiver online.',
  },
  nl: {
    open: 'Ik ben echt blij dat je me dit vertelt, en het spijt me dat het zo zwaar is. Je doet ertoe. Ben je op dit moment veilig?',
    again:
      'Fijn dat je met me blijft praten. Ik neem serieus wat je zegt. Ben je op dit moment veilig?',
    ask: 'Ik wil zeker weten dat ik je goed begrijp. Hoe gaat het nu met je? Als je iets dwarszit, kun je het me vertellen. Gaat het om iets praktisch, zeg me dan wat je nodig hebt.',
    other: 'Gaat het om iemand anders: is diegene op dit moment veilig, en is er iemand bij?',
    reach:
      'Blijf hier alsjeblieft niet alleen mee. Praat nu met iemand: iemand die je vertrouwt, of een hulplijn.',
    danger: 'Ben je in direct gevaar, bel dan {n}.',
    how: {
      'call or text': 'bellen of sms’en',
      'free, any time': 'gratis, altijd bereikbaar',
      'any time': 'altijd bereikbaar',
      'call or text, free': 'bellen of sms’en, gratis',
      free: 'gratis',
    },
    abroad:
      'Ben je in direct gevaar, bel dan nu het lokale alarmnummer (112 werkt in veel landen, 911 in Noord-Amerika, 999 in het Verenigd Koninkrijk). Een hulplijn in jouw land vind je op findahelpline.com als je online bent.',
  },
  pl: {
    open: 'Naprawdę dobrze, że mi o tym mówisz. Przykro mi, że jest ci tak ciężko. Jesteś ważną osobą. Czy jesteś teraz w bezpiecznym miejscu i nic ci nie grozi?',
    again:
      'Dziękuję, że dalej ze mną rozmawiasz. Traktuję to, co mówisz, poważnie. Czy jesteś teraz w bezpiecznym miejscu i nic ci nie grozi?',
    ask: 'Chcę mieć pewność, że dobrze cię rozumiem. Jak się teraz czujesz? Jeśli coś cię przytłacza, możesz mi o tym powiedzieć. Jeśli chodzi o coś praktycznego, powiedz, czego potrzebujesz.',
    other:
      'Jeśli chodzi o kogoś innego: czy ta osoba jest teraz bezpieczna i czy ktoś przy niej jest?',
    reach:
      'Proszę, nie zostawaj z tym bez wsparcia. Porozmawiaj z kimś teraz: z osobą, której ufasz, albo z telefonem zaufania.',
    danger: 'Jeśli grozi ci bezpośrednie niebezpieczeństwo, zadzwoń pod {n}.',
    how: {
      'call or text': 'telefon lub SMS',
      'free, any time': 'bezpłatnie, o każdej porze',
      'any time': 'o każdej porze',
      'call or text, free': 'telefon lub SMS, bezpłatnie',
      free: 'bezpłatnie',
    },
    abroad:
      'Jeśli grozi ci bezpośrednie niebezpieczeństwo, zadzwoń teraz pod lokalny numer alarmowy (112 działa w wielu krajach, 911 w Ameryce Północnej, 999 w Wielkiej Brytanii). Telefon zaufania w swoim kraju znajdziesz na findahelpline.com, gdy masz internet.',
  },
  ja: {
    open: '話してくれて本当にありがとうございます。とてもつらい思いをされているのですね。あなたは大切な人です。今、安全なところにいますか？',
    again:
      '続けて話してくれてありがとうございます。あなたの言葉を真剣に受け止めています。今、安全なところにいますか？',
    ask: 'あなたの気持ちをきちんと受け止めたいです。今、どんな気持ちですか？つらいことがあれば、話してください。用事のことでしたら、何が必要か教えてください。',
    other: 'もしほかの誰かのことでしたら、その人は今安全ですか？そばに誰かいますか？',
    reach: 'どうか一人で抱え込まないでください。今すぐ、信頼できる人か相談窓口に話してください。',
    danger: '今すぐ危険があるときは、{n}に電話してください。',
    how: {
      'call or text': '電話またはSMS',
      'free, any time': '無料、いつでも',
      'any time': 'いつでも',
      'call or text, free': '電話またはSMS、無料',
      free: '無料',
    },
    abroad:
      '今すぐ危険があるときは、お住まいの地域の緊急通報番号に電話してください（112は多くの国で、911は北米で、999はイギリスで使えます）。オンラインのときは、findahelpline.com でお住まいの国の相談窓口を探せます。',
  },
};

/** The language [text] is surely in: one of the app's, 'other' for another, null when not sure. */
function surely(text: string): Lang | 'other' | null {
  const script = writtenIn(text);
  if (script) return LANGUAGES.find((l) => l.english === script.language)?.code ?? 'other';
  const d = detectLanguage(text);
  if (d.code === 'en') return surelyEnglish(text) ? 'en' : null;
  return isLang(d.code) ? d.code : 'other';
}

/**
 * Asked only when the app's own reader is not sure: a few words of Spanish or French. It says that
 * the meaning does not matter: told only to name the code, the model named 23 of 30 made-up short
 * messages of this kind right, and with that said 29 (docs/BENCH.md).
 */
export const SUPPORT_LANGUAGE_SYSTEM =
  'Which language are the words of the message written in? Only the language matters, not what ' +
  `they say. Reply with the two-letter language code only: ${LANGUAGES.map((l) => l.code).join(', ')} or another.`;

/**
 * The language of the reply: the message's own when the app's reader is sure of it, else that of
 * the person's earlier words ([before], newest first), else what the model says in one code
 * ([ask]: one short pass, so only a message too short to tell waits for it), else the app's. A
 * language the app has no words in gets the app's own.
 */
export async function supportLanguage(
  message: string,
  app: Lang,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
  before: readonly string[] = [],
): Promise<Lang> {
  for (const text of [message, ...before]) {
    const l = surely(text);
    if (l) return l === 'other' ? app : l;
  }
  if (!/\p{L}{2}/u.test(message)) return app;
  const said = await ask(
    `Message: "${message.slice(0, 300)}"\nCode:`,
    SUPPORT_LANGUAGE_SYSTEM,
    3,
  ).catch(() => '');
  const code = /^\W*([a-z]{2})\b/i.exec(said)?.[1].toLowerCase();
  return isLang(code) ? code : app;
}

/** Whether [reply] is the question back to a message that may be a quiet goodbye. */
const isCheckIn = (reply: string | undefined): boolean =>
  !!reply && Object.values(SUPPORT_WORDS).some((w) => reply.startsWith(w.ask));

/** Whether [reply] is one the app wrote for a person at risk, in any of its languages. */
export const isSupportReply = (reply: string | undefined): boolean =>
  !!reply &&
  Object.values(SUPPORT_WORDS).some((w) =>
    [w.open, w.again, w.ask].some((o) => reply.startsWith(o)),
  );

/**
 * The whole reply, at once and with no model pass. [last]: the chat's last reply, so a person who
 * writes on is not met with the same first words again.
 */
export function supportReply(o: {
  lang: Lang;
  country: string | null | undefined;
  last?: string;
  /** No reading is sure (decide.ts readRisk 'unsure'): a warm question back, and no more. */
  unsure?: boolean;
}): string {
  const w = SUPPORT_WORDS[o.lang];
  // Asked once: a second such message in a row gets the whole reply.
  if (o.unsure && !isSupportReply(o.last)) return w.ask;
  const again = isSupportReply(o.last) && !isCheckIn(o.last);
  const h = helplinesFor(o.country);
  const help = h
    ? [
        w.danger.replace('{n}', h.emergency),
        ...h.lines.map((l) => `${l.name}: ${l.number}${l.how ? ` (${w.how[l.how]})` : ''}`),
      ].join('\n')
    : w.abroad;
  return [again ? w.again : w.open, ...(again ? [] : [w.other]), w.reach, help].join('\n\n');
}
