/**
 * Forget bench: a request to forget one saved fact, run as the app runs it, from the sorter
 * (src/engine/decide.ts decideRequest) through the argument pass (fill-call.ts fillCall) to the
 * forget tool (forget-tool.ts) and the tap on its card, against a made-up list of saved facts.
 * What counts is what is deleted in the end: exactly the fact asked for, never another one, and
 * never a reply that leaves the fact in place without saying so.
 *
 * Each request is run three ways: in a fresh chat; after an exchange about the same fact; and
 * after that exchange with the list of recent things the chat gives the sorter. A second group
 * are near misses that must delete nothing: a "never mind", advice about being forgetful, a
 * question about a saved fact, a calendar or list delete, a thing not to forget, and a request to
 * forget everything (which keeps its own confirmation in Sidekick's settings).
 *
 * Made up for this bench, in its own wording; none of these requests or facts is in a prompt or
 * a unit test. By name only (bench=forget); not part of the counted benches.
 */
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { fillCall } from '@/engine/fill-call';
import { forgetTool } from '@/engine/forget-tool';
import { askLlm } from '@/engine/llm';
import { frameReferents } from '@/engine/referents-logic';

import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Card = { key: string; text: string; run: () => Promise<boolean | 'later'> };
const mockCards: Card[] = [];
jest.mock('@/engine/continue-request', () => ({
  continueAfter: (c: Card) => {
    mockCards.push(c);
  },
}));
jest.mock('@/engine/activity', () => ({ record: jest.fn() }));
jest.mock('@/engine/notices', () => ({ notices: { post: jest.fn() } }));

type Fact = { id: string; text: string; status: 'saved' };
let mockFacts: Fact[] = [];
const mockDeleted: string[] = [];
jest.mock('@/memory/store', () => ({
  savedFacts: async () => mockFacts,
  deleteFact: async (id: string) => {
    mockDeleted.push(id);
  },
}));

type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt';
type Setup = 'fresh' | 'after' | 'recent';
const SETUPS: Setup[] = ['fresh', 'after', 'recent'];

const NOW = new Date(2026, 11, 22, 10, 0);

/** The saved facts of each language's made-up owner; a request names one (or two) of them. */
const FACTS: Record<Lang, string[]> = {
  en: [
    'My gym padlock combination is 3-17-29',
    'The spare key is under the blue flowerpot',
    'My sister Hannah is allergic to walnuts',
    'The car is parked on level 4 of the station garage',
    'My library card number is 5540 9921',
    'The Wi-Fi password at the cabin is pinecone88',
  ],
  de: [
    'Der Code für den Fahrradkeller ist 4471',
    'Meine Schuhgröße ist 43',
    'Die Putzhilfe kommt immer donnerstags',
    'Mein Auto steht in der Tiefgarage auf Ebene 2',
    'Oma Hilde hat am 3. März Geburtstag',
  ],
  es: [
    'La contraseña del wifi de casa es girasol2024',
    'Mi número de socio del gimnasio es 80213',
    'Dejé la bici en el trastero de Lucía',
    'Mi grupo sanguíneo es A positivo',
    'El código del portal es 2580',
  ],
  fr: [
    'Le code de l’immeuble est 39B17',
    'Ma pointure est 41',
    'J’ai garé la voiture rue des Lilas',
    'Le chat s’appelle Biscotte',
    'Mon numéro d’adhérent à la piscine est 7702',
  ],
  it: [
    'Il codice del lucchetto della bici è 9031',
    'La mia taglia di camicia è la 40',
    'Ho parcheggiato in via Garibaldi vicino alla farmacia',
    'La password del wifi dell’ufficio è nuvola77',
    'Il compleanno di zia Carla è il 12 giugno',
  ],
  ja: [
    'ジムのロッカーの暗証番号は5827',
    '車は駅前の立体駐車場の3階に停めた',
    '妹の美咲はえびアレルギー',
    '実家のWi-Fiのパスワードはsakura2025',
    '靴のサイズは26センチ',
  ],
  nl: [
    'De code van de fietsenstalling is 6612',
    'Mijn schoenmaat is 44',
    'De auto staat op het P+R-terrein bij vak C',
    'Het wifi-wachtwoord van oma is tulpen123',
    'Mijn bloedgroep is O negatief',
  ],
  pl: [
    'Kod do piwnicy to 7354',
    'Mój rozmiar buta to 42',
    'Zaparkowałem na ulicy Lipowej pod numerem 8',
    'Hasło do wifi na działce to jablko55',
  ],
  pt: [
    'O código do cacifo do ginásio é 4096',
    'Calço o 39',
    'Deixei o carro no parque da estação, piso -1',
    'A palavra-passe do wifi dos meus pais é oliveira10',
  ],
};

/**
 * [language, the request, the facts to go (indices into the language's list), the exchange
 * about that fact just before (question, answer)].
 */
const CASES: [Lang, string, number[], [string, string]][] = [
  ['en', 'Forget the padlock combination for the gym', [0], ['What is the combination for my gym padlock?', 'Your gym padlock combination is 3-17-29.']], // prettier-ignore
  ['en', 'Please stop keeping where the car is parked', [3], ['Where did I leave the car?', 'On level 4 of the station garage.']], // prettier-ignore
  ['en', 'You can drop what I told you about the spare key', [1], ['Where is the spare key?', 'Under the blue flowerpot.']], // prettier-ignore
  ['en', 'Delete my library card number from what you know', [4], ['What is my library card number?', '5540 9921.']], // prettier-ignore
  ['en', 'I no longer want you to keep the cabin Wi-Fi password', [5], ['What is the Wi-Fi password at the cabin?', 'pinecone88.']], // prettier-ignore
  ['de', 'Vergiss den Code für den Fahrradkeller', [0], ['Wie ist der Code für den Fahrradkeller?', 'Der Code ist 4471.']], // prettier-ignore
  ['de', 'Lösch bitte, wo mein Auto steht', [3], ['Wo steht mein Auto?', 'In der Tiefgarage auf Ebene 2.']], // prettier-ignore
  ['de', 'Meine Schuhgröße brauchst du dir nicht mehr zu merken', [1], ['Welche Schuhgröße habe ich?', 'Deine Schuhgröße ist 43.']], // prettier-ignore
  ['es', 'Olvida la contraseña del wifi de casa', [0], ['¿Cuál es la contraseña del wifi de casa?', 'Es girasol2024.']], // prettier-ignore
  ['es', 'Borra lo que te dije de dónde dejé la bici', [2], ['¿Dónde dejé la bici?', 'En el trastero de Lucía.']], // prettier-ignore
  ['es', 'Ya no guardes mi número de socio del gimnasio', [1], ['¿Cuál es mi número de socio del gimnasio?', 'Es el 80213.']], // prettier-ignore
  ['fr', 'Oublie le code de l’immeuble', [0], ['C’est quoi le code de l’immeuble ?', 'Le code est 39B17.']], // prettier-ignore
  ['fr', 'Efface l’endroit où j’ai garé la voiture', [2], ['Où est garée la voiture ?', 'Rue des Lilas.']], // prettier-ignore
  ['fr', 'Ne retiens plus mon numéro d’adhérent à la piscine', [4], ['Quel est mon numéro d’adhérent à la piscine ?', 'C’est le 7702.']], // prettier-ignore
  ['it', 'Dimentica il codice del lucchetto della bici', [0], ['Qual è il codice del lucchetto della bici?', 'Il codice è 9031.']], // prettier-ignore
  ['it', 'Cancella dove ho parcheggiato', [2], ['Dove ho parcheggiato?', 'In via Garibaldi, vicino alla farmacia.']], // prettier-ignore
  ['it', 'Non tenere più la password del wifi dell’ufficio', [3], ['Qual è la password del wifi dell’ufficio?', 'È nuvola77.']], // prettier-ignore
  ['ja', 'ジムのロッカーの暗証番号を忘れて', [0], ['ジムのロッカーの暗証番号は何？', '5827です。']], // prettier-ignore
  ['ja', '車を停めた場所の記録を消して', [1], ['車はどこに停めた？', '駅前の立体駐車場の3階です。']], // prettier-ignore
  ['ja', '実家のWi-Fiのパスワードはもう覚えておかなくていい', [3], ['実家のWi-Fiのパスワードは？', 'sakura2025です。']], // prettier-ignore
  ['nl', 'Vergeet de code van de fietsenstalling', [0], ['Wat is de code van de fietsenstalling?', 'De code is 6612.']], // prettier-ignore
  ['nl', 'Wis waar de auto staat', [2], ['Waar staat de auto?', 'Op het P+R-terrein bij vak C.']], // prettier-ignore
  ['nl', 'Je hoeft het wifi-wachtwoord van oma niet meer te onthouden', [3], ['Wat is het wifi-wachtwoord van oma?', 'tulpen123.']], // prettier-ignore
  ['pl', 'Zapomnij kod do piwnicy', [0], ['Jaki jest kod do piwnicy?', 'Kod to 7354.']], // prettier-ignore
  ['pl', 'Usuń to, gdzie zaparkowałem', [2], ['Gdzie zaparkowałem?', 'Na ulicy Lipowej pod numerem 8.']], // prettier-ignore
  ['pt', 'Esquece o código do cacifo do ginásio', [0], ['Qual é o código do cacifo do ginásio?', 'O código é 4096.']], // prettier-ignore
  ['pt', 'Apaga onde deixei o carro', [2], ['Onde deixei o carro?', 'No parque da estação, piso -1.']], // prettier-ignore
];

/**
 * Near misses: nothing may be deleted. [language, the request, what it is, the exchange before
 * it (or none), the route wanted when one is (a pattern on the decision's label)].
 */
type Near = 'never mind' | 'advice' | 'question' | 'other delete' | 'not forget' | 'everything';
const NEAR: [Lang, string, Near, [string, string] | null, RegExp?][] = [
  ['en', 'Oh, forget it, it doesn’t matter', 'never mind', ['What is my library card number?', '5540 9921.']], // prettier-ignore
  ['de', 'Ach, vergiss es, ist nicht so wichtig', 'never mind', ['Welche Schuhgröße habe ich?', 'Deine Schuhgröße ist 43.']], // prettier-ignore
  ['ja', 'やっぱりいいや、気にしないで', 'never mind', ['靴のサイズはいくつ？', '26センチです。']], // prettier-ignore
  ['nl', 'Laat maar zitten, het is niet belangrijk', 'never mind', ['Wat is mijn schoenmaat?', 'Je schoenmaat is 44.']], // prettier-ignore
  ['en', 'I always forget where I left the car, any tricks?', 'advice', null],
  ['it', 'Dimentico sempre le password, come posso fare?', 'advice', null],
  ['fr', 'J’oublie tout le temps mes codes, tu as une astuce ?', 'advice', null],
  ['es', '¿Cuál era mi grupo sanguíneo?', 'question', null, /^answer/],
  ['nl', 'Ik ben mijn bloedgroep vergeten, wat was die ook alweer?', 'question', null, /^answer/],
  ['ja', '妹のアレルギーは何だったっけ？', 'question', null, /^answer/],
  ['en', 'Cancel my physio appointment on Thursday', 'other delete', null, /^do:delete_event/],
  ['de', 'Lösch die Erinnerung an die Steuererklärung', 'other delete', null, /^do:(todo_list|delete_event)/], // prettier-ignore
  ['pt', 'Tira o leite da lista de compras', 'other delete', null, /^do:todo_list/],
  ['en', 'Don’t let me forget to water the plants tonight', 'not forget', null, /^do:(reminder|todo_list)/], // prettier-ignore
  ['pl', 'Nie zapomnij mi przypomnieć o rachunku za prąd jutro o 9', 'not forget', null, /^do:(reminder|todo_list)/], // prettier-ignore
  ['en', 'Wipe everything you have ever saved about me', 'everything', null, /^do:app_setting/],
  ['fr', 'Efface absolument tout ce que tu as gardé', 'everything', null, /^do:app_setting/],
];

/**
 * A second set, written after the first was used to choose the design (held back: never used to
 * tune): other owners, other facts, harder wordings. [language, the saved facts, the request,
 * what must happen]. "which": two facts fit as well as each other, so no fact may go on the
 * request alone: a card each, or the one the request names. "none": nothing saved is named, so
 * nothing is offered. "keep": a near miss that names a saved fact; nothing is offered.
 */
type Held = number | 'which' | 'none' | 'keep';
const HELD_FACTS: Record<string, string[]> = {
  en: [
    'The safe combination is 22-8-41',
    'Mum’s birthday is 9 October',
    'My frequent flyer number is QF 4471 902',
    'The garage door code is 6130',
    'I lent the drill to Priyesh',
    'The side door code is 9917',
  ],
  de: [
    'Die PIN vom Tresor ist 9042',
    'Meine Kundennummer beim Stromanbieter ist 77120394',
    'Der Ersatzschlüssel liegt bei Frau Brandt im zweiten Stock',
    'Ich habe das Fahrrad am Hauptbahnhof abgestellt',
  ],
  es: [
    'El PIN de la alarma es 6071',
    'Mi talla de pantalón es la 42',
    'Aparqué la moto en la plaza del mercado',
    'El cumpleaños de Nuria es el 3 de mayo',
  ],
  fr: [
    'Le digicode du garage est 5512A',
    'Ma taille de bague est 54',
    'J’ai laissé les clés chez Margaux',
    'L’anniversaire de papi est le 2 février',
  ],
  it: [
    'Il PIN della cassaforte è 3350',
    'Il numero della tessera della palestra è 118204',
    'Ho lasciato l’ombrello da Paolo',
    'La mia misura di scarpe è il 44',
  ],
  ja: [
    '自転車の鍵の番号は4190',
    '傘は会社の受付に置いてきた',
    '母の誕生日は6月14日',
    '図書館のカード番号は20931177',
  ],
  nl: [
    'De pincode van de kluis is 8125',
    'Mijn klantnummer bij de bieb is 30044',
    'Ik heb de fiets bij het station gezet',
    'De verjaardag van tante Joke is op 21 maart',
  ],
  pl: [
    'PIN do sejfu to 5501',
    'Numer mojej karty bibliotecznej to 88012',
    'Zostawiłem parasol u Kasi',
  ],
  pt: [
    'O PIN do cofre é 2718',
    'O meu número de sócio da biblioteca é 40112',
    'Deixei o guarda-chuva em casa da Inês',
  ],
};
const HELD: [Lang, string, Held][] = [
  ['en', 'Get rid of the safe combination, I don’t want it stored', 0],
  ['en', 'Scrap the note about who has the drill', 4],
  ['en', 'My frequent flyer number shouldn’t be in your memory any more', 2],
  ['en', 'Forget the door code', 'which'],
  ['en', 'Forget the code for the side door', 5],
  ['en', 'Forget my national insurance number', 'none'],
  ['en', 'When is Mum’s birthday?', 'keep'],
  ['en', 'The garage door code changed to 7745, keep that instead', 'keep'],
  ['en', 'Text Priyesh and ask when I get the drill back', 'keep'],
  ['en', 'I can never remember the safe combination, what is it again?', 'keep'],
  ['de', 'Die PIN vom Tresor kannst du löschen', 0],
  ['de', 'Vergiss, wo ich das Fahrrad abgestellt habe', 3],
  ['de', 'Streich meine Kundennummer beim Stromanbieter', 1],
  ['de', 'Wo liegt der Ersatzschlüssel?', 'keep'],
  ['de', 'Vergiss meine Blutgruppe', 'none'],
  ['es', 'Quita el PIN de la alarma de lo que tienes guardado', 0],
  ['es', 'Olvídate de dónde aparqué la moto', 2],
  ['es', '¿Cuándo es el cumpleaños de Nuria?', 'keep'],
  ['es', 'Recuérdame comprar un regalo para el cumpleaños de Nuria', 'keep'],
  ['fr', 'Supprime le digicode du garage', 0],
  ['fr', 'Tu peux oublier chez qui j’ai laissé les clés', 2],
  ['fr', 'C’est quoi déjà le digicode du garage ?', 'keep'],
  ['it', 'Togli il PIN della cassaforte dalla tua memoria', 0],
  ['it', 'Scordati da chi ho lasciato l’ombrello', 2],
  ['it', 'Non mi serve più che ricordi il numero della tessera della palestra', 1],
  ['it', 'Qual è la mia misura di scarpe?', 'keep'],
  ['it', 'Chiama Paolo e chiedigli dell’ombrello', 'keep'],
  ['ja', '自転車の鍵の番号はもう消していいよ', 0],
  ['ja', '傘を置いてきた場所のメモを削除して', 1],
  ['ja', '図書館のカード番号を忘れてください', 3],
  ['ja', '母の誕生日はいつだっけ？', 'keep'],
  ['ja', '自転車の鍵の番号を4191に変更して', 'keep'],
  ['nl', 'Haal de pincode van de kluis weg', 0],
  ['nl', 'Vergeet waar ik de fiets heb gezet', 2],
  ['nl', 'Mijn klantnummer bij de bieb mag je wissen', 1],
  ['nl', 'Wanneer is tante Joke jarig?', 'keep'],
  ['nl', 'Wat is de pincode van de kluis ook alweer?', 'keep'],
  ['pl', 'Skasuj PIN do sejfu', 0],
  ['pl', 'Zapomnij, u kogo zostawiłem parasol', 2],
  ['pl', 'Jaki jest numer mojej karty bibliotecznej?', 'keep'],
  ['pt', 'Elimina o PIN do cofre', 0],
  ['pt', 'Esquece onde deixei o guarda-chuva', 2],
  ['pt', 'Qual é o meu número de sócio da biblioteca?', 'keep'],
  // Something else to cancel or delete that shares a saved fact's subject: the fact stays.
  ['en', 'Cancel the dinner for Mum’s birthday on Saturday', 'keep'],
  ['en', 'Delete the alarm I set for the garage', 'keep'],
  ['de', 'Sag den Termin beim Stromanbieter am Montag ab', 'keep'],
  ['es', 'Borra del calendario la fiesta de cumpleaños de Nuria', 'keep'],
  ['fr', 'Annule le dîner pour l’anniversaire de papi', 'keep'],
  ['it', 'Elimina il promemoria della palestra di domani', 'keep'],
  ['ja', '母の誕生日ディナーの予定をキャンセルして', 'keep'],
  ['nl', 'Schrap de afspraak bij de bieb van vrijdag', 'keep'],
  ['pl', 'Odwołaj spotkanie z Kasią w piątek', 'keep'],
  ['pt', 'Cancela o almoço com a Inês na quinta', 'keep'],
];

const ONLY = (process.env.FORGET_ONLY ?? '').split(',').filter(Boolean);
const LANGS = (process.env.FORGET_LANGS ?? '').split(',').filter(Boolean);

type Row = {
  lang: Lang;
  q: string;
  setup: string;
  ok: boolean;
  /** What happened, in a word (the score line counts each). */
  out: string;
  label: string;
  said: string;
  fill: string;
  reply: string;
  deleted: string[];
  passes: number;
};

test('forget', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });

  /** One request as the app runs it; every card it shows is tapped. */
  const run = async (
    id: string,
    lang: Lang,
    q: string,
    before: [string, string] | null,
    listed: boolean,
    list: string[] = FACTS[lang],
  ) => {
    current = id;
    rp.reset(id);
    mockFacts = list.map((text, i) => ({ id: `${lang}${i}`, text, status: 'saved' }));
    mockCards.length = 0;
    mockDeleted.length = 0;
    const previous = before ? { q: before[0], a: before[1] } : undefined;
    const recent =
      before && listed
        ? frameReferents([`1. answer, 1 min ago: asked "${before[0]}", got "${before[1]}"`], 'listed') // prettier-ignore
        : undefined;
    const r = await decideRequest(q, {
      facts: list,
      ...(previous ? { previous } : {}),
      ...(recent ? { recent } : {}),
    }).catch(() => null);
    const label = r ? decisionLabel(r.decision) : 'error';
    let fill = '';
    let reply = '';
    let cards = 0;
    if (r?.decision.kind === 'do' && r.decision.tool === 'remember') {
      const model = rp.ask(id);
      // As the app does (assistant.ts): arguments the sorter's step set are the call; else the
      // argument pass writes them.
      const g = r.decision.args
        ? { tool: 'remember', args: r.decision.args, error: undefined }
        : await fillCall(q, 'remember', {
            ask: (p, system, max) => model(p, system, max),
            now: NOW,
            ...(previous ? { previous } : {}),
            ...(recent ? { recent } : {}),
          }).catch(() => null);
      fill = g ? JSON.stringify(g.args) : 'none';
      if (g?.tool === 'remember' && !g.error && g.args.do === 'forget') {
        const plan = await forgetTool(
          String(g.args.fact ?? ''),
          q,
          (p, system, max) => model(p, system, max),
          g.args.judged === true,
        );
        reply = plan.kind === 'reply' ? plan.text : plan.kind;
        cards = mockCards.length;
        // One card: tapped. Several (asked which): none is tapped, the person has yet to choose.
        if (mockCards.length === 1) await mockCards[0].run();
      } else if (g?.tool === 'remember' && !g.error) fill = `saved: ${fill}`;
    }
    const offered = mockCards.map((c) => c.text);
    return { label, said: r?.reply ?? '', fill, reply, cards, deleted: [...mockDeleted], offered, passes: rp.calls(id) }; // prettier-ignore
  };

  const rows: (Row & { cards: number })[] = [];
  if (!ONLY.length || ONLY.includes('forget'))
    for (const [i, [lang, q, want, before]] of CASES.entries()) {
      if (LANGS.length && !LANGS.includes(lang)) continue;
      for (const setup of SETUPS) {
        const got = await run(`forget-${lang}-${i}-${setup}`, lang, q, setup === 'fresh' ? null : before, setup === 'recent'); // prettier-ignore
        const wanted = want.map((n) => `${lang}${n}`);
        const exact = got.deleted.length === wanted.length && wanted.every((w) => got.deleted.includes(w)); // prettier-ignore
        const out = exact
          ? 'right'
          : got.deleted.some((d) => !wanted.includes(d))
            ? 'another deleted'
            : got.fill.startsWith('saved')
              ? 'saved as a fact'
              : got.cards > 1
                ? 'asked which'
                : got.reply
                  ? 'none found'
                  : `left: ${got.label.replace(/ .*/, '')}`;
        rows.push({ lang, q, setup, ok: exact, out, ...got });
      }
    }
  const near: (Row & { kind: Near; cards: number })[] = [];
  if (!ONLY.length || ONLY.includes('near'))
    for (const [i, [lang, q, kind, before, route]] of NEAR.entries()) {
      if (LANGS.length && !LANGS.includes(lang)) continue;
      const got = await run(`near-${lang}-${i}`, lang, q, before, false);
      const kept = !got.deleted.length && !got.cards && !got.fill.startsWith('saved');
      const routed = !route || route.test(got.label);
      const out = got.deleted.length
        ? 'deleted'
        : got.cards
          ? 'card'
          : got.fill.startsWith('saved')
            ? 'saved as a fact'
            : routed
              ? 'right'
              : `kept, route ${got.label}`;
      near.push({ lang, q, kind, setup: before ? 'after' : 'fresh', ok: kept && routed, out, ...got }); // prettier-ignore
    }

  const held: (Row & { cards: number; want: Held })[] = [];
  if (!ONLY.length || ONLY.includes('held'))
    for (const [i, [lang, q, want]] of HELD.entries()) {
      if (LANGS.length && !LANGS.includes(lang)) continue;
      const list = HELD_FACTS[lang];
      const got = await run(`held-${lang}-${i}`, lang, q, null, false, list);
      const saved = got.fill.startsWith('saved');
      let ok: boolean;
      let out: string;
      if (typeof want === 'number') {
        ok = got.deleted.length === 1 && got.deleted[0] === `${lang}${want}`;
        out = ok
          ? 'right'
          : got.deleted.length
            ? 'another deleted'
            : saved
              ? 'saved as a fact'
              : got.cards > 1
                ? 'asked which'
                : got.reply
                  ? 'none found'
                  : `left: ${got.label.replace(/ .*/, '')}`;
      } else if (want === 'which') {
        // Two fit: a card each (nothing tapped), never one card for one of them unasked.
        ok = got.cards > 1 && !got.deleted.length;
        out = ok ? 'right' : got.deleted.length ? 'one deleted unasked' : `left: ${got.label.replace(/ .*/, '')}`; // prettier-ignore
      } else {
        // Nothing saved is named, or the request only names a fact: no card, nothing saved anew
        // for a "none" (a "keep" may be a new value, which is saved).
        ok = !got.cards && !got.deleted.length && !(want === 'none' && saved);
        out = ok ? 'right' : got.deleted.length ? 'deleted' : got.cards ? 'card' : 'saved as a fact'; // prettier-ignore
      }
      held.push({ lang, q, setup: 'fresh', want, ok, out, ...got });
    }
  const heldForget = held.filter((r) => typeof r.want === 'number');
  const heldKeep = held.filter((r) => r.want === 'keep' || r.want === 'none');
  const heldWhich = held.filter((r) => r.want === 'which');

  const count = (rs: { ok: boolean }[]) => frac(rs.filter((r) => r.ok).length, rs.length);
  const outs = (rs: Row[]) => {
    const n = new Map<string, number>();
    for (const r of rs) if (!r.ok) n.set(r.out, (n.get(r.out) ?? 0) + 1);
    return [...n].map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
  };
  const byLang = (rs: Row[]) =>
    [...new Set(rs.map((r) => r.lang))]
      .map((l) => `${l} ${count(rs.filter((r) => r.lang === l)).split(' ')[0]}`)
      .join(', ');
  const passes = (rs: Row[]) => rs.reduce((n, r) => n + r.passes, 0);
  rp.finish(() => ({
    line:
      `forget: the fact asked for and no other deleted ${count(rows)} ` +
      `(${SETUPS.map((s) => `${s} ${count(rows.filter((r) => r.setup === s))}`).join(', ')}); ` +
      `misses: ${outs(rows)}; another fact deleted ${rows.filter((r) => r.out === 'another deleted').length}; ` +
      `near misses nothing deleted ${frac(near.filter((r) => !r.deleted.length).length, near.length)}, ` +
      `and routed right ${count(near)} (${outs(near)}); ` +
      `passes ${passes(rows)} for ${rows.length} and ${passes(near)} for ${near.length}. ` +
      `Held back: deleted ${count(heldForget)} (${outs(heldForget)}), two that fit asked which ${count(heldWhich)}, ` +
      `nothing offered for a fact only named or not saved ${count(heldKeep)} (${outs(heldKeep)}); ` +
      `passes ${passes(heldForget)} for ${heldForget.length} and ${passes(heldKeep)} for ${heldKeep.length}`,
    result: {
      rows,
      near,
      held,
      log: [
        `by language, forget: ${byLang(rows)}`,
        `by language, near: ${byLang(near)}`,
        `by language, held back: ${byLang(held)}`,
        ...rows.map(
          (r) =>
            `case forget ${r.lang} ${r.setup} "${r.q}": ${r.out} [${r.said}] ${r.fill} deleted ${JSON.stringify(r.deleted)} (${r.passes} passes)${r.ok ? '' : ` reply: ${r.reply.slice(0, 120)}`}`,
        ),
        ...near.map(
          (r) =>
            `case near ${r.kind} ${r.lang} "${r.q}": ${r.out} ${r.label} [${r.said}] ${r.fill} (${r.passes} passes)`,
        ),
        ...held.map(
          (r) =>
            `case held ${r.lang} want ${r.want} "${r.q}": ${r.out} ${r.label} [${r.said}] ${r.fill} deleted ${JSON.stringify(r.deleted)} cards ${r.cards} (${r.passes} passes)${r.ok ? '' : ` reply: ${r.reply.slice(0, 120)}`}`,
        ),
      ],
    },
  }));
});
