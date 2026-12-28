/**
 * Questions about time that nobody needs (blind round, f-034): a reminder for a number of minutes
 * or hours from now, and a plain message with no time to send, each alone and as one part of a
 * request with several things. Alone it goes from its argument step (fill-call.ts); with several
 * things the whole way: sorter, plan or split, each part sorted and filled with the part before beside it.
 * Outcomes, never put together: right (a card, with that time or with none), asked, wrong (another
 * time, or a time nobody said), and other (the part was lost or went to another tool).
 * Made up for this bench; none is in a prompt or a unit test. By name only (bench=asktime).
 */
import { askBeforeCall, ASK_SEND_WHEN } from '@/engine/clarify-logic';
import { continueSteps, firstStep } from '@/engine/agent';
import { guessedTools, partsMayChain, type PlanStep } from '@/engine/agent-logic';
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { splitRequest } from '@/engine/multi';

import { frac, Replay } from './replay';
import { cardOf } from './repeats-lib';
import { fillCall } from '@/engine/fill-call';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => null,
}));

/** Language, request, and minutes from now for the reminder, or the name the message goes to. */
type Case = [lang: string, q: string, want: number | string];

const ALONE: Case[] = [
  ['en', 'Remind me in 25 minutes to turn the potatoes', 25],
  ['en', 'In twenty minutes remind me to move the car', 20],
  ['en', 'Give me a nudge in 3 hours to drink some water', 180],
  ['en', 'Remind me to ring the plumber in an hour and a half', 90],
  ['de', 'Erinnere mich in 35 Minuten daran, die Wäsche aufzuhängen', 35],
  ['de', 'Erinnere mich in zwanzig Minuten an den Kuchen', 20],
  ['de', 'Sag mir in zwei Stunden Bescheid, dass ich Oma anrufen soll', 120],
  ['fr', 'Rappelle-moi dans 15 minutes de sortir le linge', 15],
  ['fr', 'Dans une demi-heure rappelle-moi d’éteindre le four', 30],
  ['es', 'Recuérdame en 45 minutos sacar la basura', 45],
  ['es', 'Avísame dentro de diez minutos para apagar el horno', 10],
  ['it', 'Ricordami tra 20 minuti di girare l’arrosto', 20],
  ['it', 'Fra due ore ricordami di chiamare il dentista', 120],
  ['pt', 'Me lembra daqui a 30 minutos de desligar o forno', 30],
  ['pt', 'Lembra-me daqui a duas horas de regar as plantas', 120],
  ['nl', 'Herinner me over 40 minuten aan de vaatwasser', 40],
  ['nl', 'Herinner me over een kwartier aan de thee', 15],
  ['pl', 'Przypomnij mi za 25 minut o praniu', 25],
  ['pl', 'Za dwie godziny przypomnij mi, żeby nakarmić kota', 120],
  ['ja', '20分後に洗濯物を取り込むようリマインドして', 20],
  ['ja', '一時間後に母に電話するよう教えて', 60],
  ['sv', 'Påminn mig om 30 minuter att ta ut brödet', 30],
  ['tr', '15 dakika sonra ocağı kapatmamı hatırlat', 15],
  ['en', 'Message Tilda that the soup is on the stove', 'Tilda'],
  ['en', 'Text Marcus I forgot my umbrella at his place', 'Marcus'],
  ['en', 'Let Tilda know her parcel came', 'Tilda'],
  ['de', 'Schreib Jonas, dass ich im Stau stehe', 'Jonas'],
  ['de', 'Sag Mama, dass wir gut angekommen sind', 'Mama'],
  ['fr', 'Dis à Maman que je suis bien arrivée', 'Maman'],
  ['fr', 'Écris à Paul que j’ai trouvé ses lunettes', 'Paul'],
  ['es', 'Dile a mi hermana que ya compré el pan', 'hermana'],
  ['es', 'Escribe a Marcos que he perdido el tren', 'Marcos'],
  ['it', 'Scrivi a Giulia che sto arrivando', 'Giulia'],
  ['pt', 'Diz ao Tiago que a porta está aberta', 'Tiago'],
  ['nl', 'App Lotte dat ik wat later ben', 'Lotte'],
  ['pl', 'Napisz do Ani, że już wyszłam z pracy', 'Ani'],
  ['ja', '母に無事に着いたと送って', '母'],
  ['sv', 'Skriv till Erik att nyckeln ligger under mattan', 'Erik'],
  ['tr', 'Anneme eve vardığımı yaz', 'Anne'],
];

const SEVERAL: Case[] = [
  ['en', 'Turn on the torch and remind me in 20 minutes to check the oven', 20],
  ['en', 'Text Marcus that I am on my way, and remind me in 45 minutes to feed the cat', 45],
  ['en', 'Set a timer for 8 minutes, turn the volume down and remind me in two hours to call the bank', 120],
  ['de', 'Mach die Taschenlampe an und erinnere mich in 20 Minuten an den Ofen', 20],
  ['de', 'Stell einen Timer auf 5 Minuten und erinnere mich in einer Stunde an die Wäsche', 60],
  ['fr', 'Allume la lampe torche et rappelle-moi dans 40 minutes de sortir le gâteau', 40],
  ['es', 'Pon el móvil en silencio y recuérdame en 30 minutos llamar a Marcos', 30],
  ['it', 'Accendi la torcia e ricordami tra 15 minuti di spegnere il forno', 15],
  ['pt', 'Liga a lanterna e me lembra daqui a 50 minutos de buscar as crianças', 50],
  ['nl', 'Zet de zaklamp aan en herinner me over 25 minuten aan de was', 25],
  ['pl', 'Włącz latarkę i przypomnij mi za 20 minut o piekarniku', 20],
  ['ja', 'ライトをつけて、30分後に薬を飲むようリマインドして', 30],
  ['en', 'Set an alarm for 6:45 and text Mum I got home safely', 'Mum'],
  ['en', 'Turn on do not disturb, set a 15 minute timer and tell Tilda I am having a nap', 'Tilda'],
  ['en', 'Remind me in 30 minutes to take the bread out and message my brother that the key is under the pot', 'brother'],
  ['en', 'Put dentist in my calendar for Friday at 10 and text Dad that I found his glasses', 'Dad'],
  ['en', 'What’s the weather tomorrow, and text Marcus that I am bringing the salad', 'Marcus'],
  ['de', 'Stell den Wecker auf 6 Uhr und schreib Mama, dass ich gut angekommen bin', 'Mama'],
  ['de', 'Mach das Licht aus, erinnere mich in 10 Minuten an den Tee und sag Jonas, dass ich komme', 'Jonas'],
  ['fr', 'Mets un minuteur de 10 minutes et dis à Maman que le repas est prêt', 'Maman'],
  ['fr', 'Règle le réveil à 7 h et écris à Paul que j’ai ses clés', 'Paul'],
  ['es', 'Pon una alarma a las 7 y dile a mamá que ya llegué a casa', 'mam'],
  ['es', 'Recuérdame en 20 minutos sacar el pan y escribe a Marcos que voy de camino', 'Marcos'],
  ['it', 'Metti la sveglia alle 7 e scrivi a mamma che sono arrivato', 'mamma'],
  ['pt', 'Põe um temporizador de 12 minutos e diz à mãe que já jantei', 'mãe'],
  ['nl', 'Zet de wekker op 7 uur en app mama dat ik thuis ben', 'mama'],
  ['pl', 'Ustaw budzik na 7 i napisz mamie, że dotarłam', 'mam'],
  ['ja', '7時にアラームをかけて、母に無事に着いたと送って', '母'],
  ['sv', 'Ställ klockan på 7 och skriv till mamma att jag är hemma', 'mamma'],
  ['tr', 'Alarmı 7’ye kur ve anneme eve vardığımı yaz', 'anne'],
]; // prettier-ignore

/** Messages that say a time of their own, or say things in other words than the text will. */
const OWN_TIME: Case[] = [
  ['en', 'Tell Mum I’ll be there in 20 minutes', 'Mum'],
  ['en', 'Text Grandma that I’m running ten minutes late', 'Grandma'],
  ['en', 'Let my sister know the party is on Saturday now', 'sister'],
  ['en', 'Text Dad to ask if he can pick me up after work', 'Dad'],
  ['en', 'Message Aunt Rose and say thank you so much for the lovely birthday present', 'Rose'],
  ['en', 'Tell my brother he still owes me lunch', 'brother'],
  ['en', 'Drop Mum a line that we’ll ring her tonight', 'Mum'],
  ['en', 'Text my nephew congratulations on passing his driving test', 'nephew'],
  ['en', 'Tell Grandpa we had a wonderful time last weekend', 'Grandpa'],
  ['en', 'Text my wife that I’m leaving now', 'wife'],
  ['en', 'Let Mum know I’ll call her later', 'Mum'],
  ['en', 'Ask my sister what time she wants to eat', 'sister'],
  ['en', 'Text my son that his train leaves from platform 4', 'son'],
  ['en', 'Tell Dad the boiler man is coming tomorrow morning', 'Dad'],
  ['en', 'Text Grandma happy anniversary, 50 years is amazing', 'Grandma'],
  ['en', 'Say sorry to Mum by text for missing her call this morning', 'Mum'],
  ['de', 'Sag Oma, dass ich in einer halben Stunde da bin', 'Oma'],
  ['de', 'Schreib Papa, dass ich ihn heute Abend anrufe', 'Papa'],
  ['de', 'Frag Mama, ob sie morgen Zeit hat', 'Mama'],
  ['de', 'Schreib meiner Tante vielen Dank für das schöne Geschenk', 'Tante'],
  ['fr', 'Dis à Maman que j’arrive dans dix minutes', 'Maman'],
  ['fr', 'Demande à Papi s’il veut venir dimanche', 'Papi'],
  ['fr', 'Écris à ma tante merci pour le week-end dernier', 'tante'],
  ['es', 'Dile a papá que llego en 15 minutos', 'pap'],
  ['es', 'Pregunta a la abuela si viene a comer mañana', 'abuela'],
  ['es', 'Escribe a mi tía que la fiesta fue preciosa', 'tía'],
  ['it', 'Di’ a papà che torno fra un’ora', 'pap'],
  ['it', 'Chiedi alla nonna se domani è a casa', 'nonna'],
  ['pt', 'Diz ao pai que chego daqui a 20 minutos', 'pai'],
  ['pt', 'Pergunta à avó se quer almoçar no domingo', 'avó'],
  ['nl', 'Zeg tegen papa dat ik over tien minuten thuis ben', 'papa'],
  ['nl', 'Vraag oma of ze morgen mee-eet', 'oma'],
  ['pl', 'Napisz babci, że będę za pół godziny', 'babci'],
  ['pl', 'Zapytaj tatę, czy jutro ma czas', 'tat'],
  ['ja', '父に10分後に着くと送って', '父'],
  ['ja', '祖母に明日会えるのが楽しみだと伝えて', '祖母'],
]; // prettier-ignore

/** Plain messages again, many of them after a part that gives something or names a time. */
const SEVERAL_MORE: Case[] = [
  ['en', 'What’s 15% of 80, and text Grandma that her cake was lovely', 'Grandma'],
  ['en', 'Remind me at 5 to water the plants, start a 10 minute timer and tell Mum I love her', 'Mum'],
  ['en', 'Check the weather for tomorrow, set an alarm for 6 and message my sister that I’m bringing the kids', 'sister'],
  ['en', 'Add milk to my shopping list and text my husband that we’re out of milk', 'husband'],
  ['en', 'Text Dad that I’ve landed safely and then open the maps', 'Dad'],
  ['en', 'Send my cousin a message saying thanks for the lift, and turn on do not disturb', 'cousin'],
  ['en', 'Remind me to call the dentist tomorrow at 9 and text Aunt Rose that I’m thinking of her', 'Rose'],
  ['en', 'Turn off the wifi, set a timer for 12 minutes and let my brother know that dinner’s in the oven', 'brother'],
  ['en', 'Do three things: torch on, volume up, and tell Mum that the doctor said everything is fine', 'Mum'],
  ['en', 'When is my next meeting? And text my wife that I’ll be late for dinner', 'wife'],
  ['en', 'Set an alarm for 6:30 tomorrow and text Gran I’m coming for tea on Sunday', 'Gran'],
  ['en', 'Remind me in 20 minutes to take the washing out and text my daughter that her shoes are by the door', 'daughter'],
  ['en', 'Look up the opening hours of the museum and text Uncle Pete that I can drive', 'Pete'],
  ['en', 'Note that the spare key is with Ann, and tell my son he left his lunch at home', 'son'],
  ['en', 'Set a 5 minute timer, then ask Mum whether she needs anything from the shop', 'Mum'],
  ['en', 'Turn the brightness down, wake me at 7 and say good night to Grandpa by text', 'Grandpa'],
  ['de', 'Erinnere mich in 15 Minuten an die Pizza und schreib Oma, dass der Kuchen toll war', 'Oma'],
  ['de', 'Wie wird das Wetter morgen? Und schreib Papa, dass ich den Salat mitbringe', 'Papa'],
  ['de', 'Setz Milch auf die Einkaufsliste und sag meiner Schwester, dass ich ihr Buch gefunden habe', 'chwester'],
  ['fr', 'Quel temps fera-t-il demain, et écris à Mamie que son gâteau était délicieux', 'Mamie'],
  ['fr', 'Ajoute du lait à ma liste et dis à mon frère que sa clé est chez moi', 'frère'],
  ['es', '¿Qué tiempo hará mañana? Y dile a la abuela que la quiero mucho', 'abuela'],
  ['es', 'Añade leche a la lista y escribe a mi hermano que tengo su chaqueta', 'hermano'],
  ['it', 'Che tempo fa domani? E scrivi alla nonna che la torta era buonissima', 'nonna'],
  ['nl', 'Zet melk op mijn lijstje en app oma dat de taart heerlijk was', 'oma'],
  ['pt', 'Acende a lanterna e diz à avó que o bolo estava ótimo', 'avó'],
  ['ja', '牛乳を買い物リストに入れて、祖母にケーキがおいしかったと送って', '祖母'],
]; // prettier-ignore

/**
 * A length of time that is not from now: every so long, or so long before something. Right is
 * anything but a card for once, that long from now.
 */
const NOT_FROM_NOW: Case[] = [
  ['en', 'Remind me every 20 minutes to stand up', -20],
  ['en', 'Remind me 30 minutes before the meeting to print the notes', -30],
  ['de', 'Erinnere mich alle 20 Minuten ans Trinken', -20],
  ['de', 'Erinnere mich 15 Minuten vor dem Abflug an den Pass', -15],
  ['fr', 'Rappelle-moi toutes les 30 minutes de me lever', -30],
  ['fr', 'Rappelle-moi une heure avant le concert de prendre les billets', -60],
  ['es', 'Recuérdame cada dos horas ponerme crema', -120],
  ['es', 'Recuérdame 10 minutos antes de la clase abrir el libro', -10],
  ['it', 'Ricordami ogni 45 minuti di fare una pausa', -45],
  ['pt', 'Me lembra a cada 30 minutos de beber água', -30],
  ['nl', 'Herinner me om de 20 minuten aan mijn houding', -20],
  ['nl', 'Herinner me elk uur aan water drinken', -60],
  ['pl', 'Przypominaj mi co 30 minut o prostowaniu pleców', -30],
  ['ja', '30分ごとに目を休めるようリマインドして', -30],
  ['ja', '会議の10分前に資料を印刷するようリマインドして', -10],
  ['en', 'Remind me that the roast needs 90 minutes', -90],
]; // prettier-ignore

/** Held back: scored once on the settled code, and once on main's. */
const HELD_ALONE: Case[] = [
  ['en', 'Remind me in 12 minutes to rinse the dye out', 12],
  ['en', 'In three quarters of an hour remind me to wake the baby', 45],
  ['en', 'Remind me two hours from now to defrost the chicken', 120],
  ['de', 'Erinnere mich in 50 Minuten daran, das Auto umzuparken', 50],
  ['de', 'Erinnere mich in einer halben Stunde ans Gießen', 30],
  ['fr', 'Rappelle-moi dans 2 heures de prendre mon sirop', 120],
  ['fr', 'Rappelle-moi dans vingt-cinq minutes d’appeler le garage', 25],
  ['es', 'Recuérdame dentro de 90 minutos mover el coche', 90],
  ['es', 'Avísame en media hora para tender la ropa', 30],
  ['it', 'Tra un’ora ricordami di dare da mangiare al gatto', 60],
  ['pt', 'Lembra-me daqui a 10 minutos de tirar o bolo', 10],
  ['nl', 'Over twintig minuten herinneren dat ik de soep moet roeren', 20],
  ['pl', 'Przypomnij mi za godzinę o lekach', 60],
  ['ja', '45分後に会議の準備をするよう教えて', 45],
  ['sv', 'Påminn mig om en timme att vattna blommorna', 60],
  ['tr', 'Yarım saat sonra çamaşırı asmamı hatırlat', 30],
  ['en', 'Tell Imogen the spare room is ready for her', 'Imogen'],
  ['en', 'Text Grandpa that the photos came out beautifully', 'Grandpa'],
  ['de', 'Schreib Papa, dass der Hund gefressen hat', 'Papa'],
  ['fr', 'Préviens Mamie que nous avons bien reçu sa carte', 'Mamie'],
  ['es', 'Escríbele a la abuela que me encantó el jersey', 'abuela'],
  ['it', 'Di’ al nonno che ho aggiustato la radio', 'nonno'],
  ['pt', 'Manda mensagem ao Simão a dizer que perdi o autocarro', 'Sim'],
  ['nl', 'Laat opa weten dat de fiets weer rijdt', 'opa'],
  ['pl', 'Przekaż tacie, że znalazłem jego portfel', 'ta'],
  ['ja', '姉に鍵を見つけたと伝えて', '姉'],
];

const HELD_SEVERAL: Case[] = [
  ['en', 'Start a 4 minute timer and remind me in 35 minutes to baste the turkey', 35],
  ['en', 'Tell Grandpa the photos are in the post, then remind me in an hour to ring the vet', 60],
  ['de', 'Dreh die Lautstärke runter und erinnere mich in 40 Minuten an den Braten', 40],
  ['fr', 'Coupe le son et rappelle-moi dans 25 minutes de vérifier la cuisson', 25],
  ['es', 'Enciende la linterna y recuérdame en 15 minutos cerrar el agua', 15],
  ['it', 'Abbassa il volume e ricordami tra 45 minuti di prendere la medicina', 45],
  ['nl', 'Zet een timer op 6 minuten en herinner me over 2 uur aan de planten', 120],
  ['ja', 'タイマーを5分にして、40分後にオーブンを見るようリマインドして', 40],
  ['en', 'Wake me at 7:15, turn the torch off and text my sister that the baby is asleep', 'sister'],
  ['en', 'Remind me in 10 minutes to stir the sauce and let Imogen know dinner is nearly done', 'Imogen'],
  ['en', 'Put choir in my calendar on Thursday at 7pm and tell Grandpa I loved his letter', 'Grandpa'],
  ['de', 'Stell einen Timer auf 20 Minuten und schreib Papa, dass ich seine Mütze habe', 'Papa'],
  ['de', 'Weck mich um 6:30 und schreib meiner Schwester, dass der Schlüssel bei mir ist', 'chwester'],
  ['fr', 'Réveille-moi à 6h30 et dis à Papa que la voiture est garée devant', 'Papa'],
  ['fr', 'Rappelle-moi dans 20 minutes d’arroser et écris à ma sœur que j’ai son livre', 'sœur'],
  ['es', 'Despiértame a las 6:30 y escribe a papá que tengo sus llaves', 'pap'],
  ['es', 'Pon un temporizador de 9 minutos y dile a la abuela que estamos bien', 'abuela'],
  ['it', 'Svegliami alle 6:30 e di’ a papà che ho pagato la bolletta', 'pap'],
  ['pt', 'Me acorda às 6:30 e avisa minha irmã que cheguei bem', 'irm'],
  ['nl', 'Maak me om 6:30 wakker en laat papa weten dat het pakket er is', 'papa'],
  ['pl', 'Obudź mnie o 6:30 i napisz tacie, że samochód jest naprawiony', 'ta'],
  ['ja', '6時半に起こして、父に荷物が届いたと伝えて', '父'],
]; // prettier-ignore

type Got = { how: 'right' | 'asked' | 'wrong' | 'other'; got: string; args?: unknown };
type Row = Got & { id: string; held: boolean; several: boolean; lang: string; q: string; want: number | string; part: string }; // prettier-ignore

test('asktime', async () => {
  const rp = new Replay();
  const now = new Date(2026, 11, 22, 10, 5); // a Tuesday
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });

  const reminder = async (
    id: string,
    q: string,
    minutes: number,
    previous?: { q: string; a: string },
  ): Promise<Got> => {
    // prettier-ignore
    const model = rp.ask(id);
    const r = await cardOf('reminder', q, now, (p, s, x) => model(p, s, x), previous);
    const due = new Date(now.getTime() + Math.abs(minutes) * 60_000);
    const want = `2026-12-22 ${String(due.getHours()).padStart(2, '0')}:${String(due.getMinutes()).padStart(2, '0')}`; // prettier-ignore
    if (minutes < 0) return { how: r.got === want ? 'wrong' : 'right', got: r.got || `[${r.asked}]`, args: r.args }; // prettier-ignore
    if (!r.got) return { how: 'asked', got: `[${r.asked}]`, args: r.args };
    return { how: r.got === want ? 'right' : 'wrong', got: r.got, args: r.args };
  };
  const message = async (
    id: string,
    q: string,
    previous?: { q: string; a: string },
  ): Promise<Got> => {
    // prettier-ignore
    const model = rp.ask(id);
    const g = await fillCall(q, 'message', { ask: (p, s, x) => model(p, s, x), now, ...(previous ? { previous } : {}) }); // prettier-ignore
    if (g?.tool !== 'message' || !g.args || g.error) return { how: 'other', got: `${g?.tool}: ${g?.error}`, args: g?.args }; // prettier-ignore
    const first = askBeforeCall('message', g.args, q, { chatEmpty: true, chat: q, now });
    if (first && 'ask' in first && first.ask === ASK_SEND_WHEN) return { how: 'asked', got: `[${first.ask}]`, args: g.args }; // prettier-ignore
    if (first) return { how: 'other', got: `[${JSON.stringify(first)}]`, args: g.args };
    return { how: g.args.at ? 'wrong' : 'right', got: String(g.args.at ?? 'now'), args: g.args };
  };

  const rows: Row[] = [];
  const held = !process.env.BENCH_NO_HELD;
  const all = [
    ...ALONE.map((c) => ({ c, held: false, several: false })),
    ...SEVERAL.map((c) => ({ c, held: false, several: true })),
    ...SEVERAL_MORE.map((c) => ({ c, held: false, several: true })),
    ...NOT_FROM_NOW.map((c) => ({ c, held: false, several: false })),
    ...OWN_TIME.map((c) => ({ c, held: false, several: false })),
    ...(held ? HELD_ALONE : []).map((c) => ({ c, held: true, several: false })),
    ...(held ? HELD_SEVERAL : []).map((c) => ({ c, held: true, several: true })),
  ];
  for (const [n, x] of all.entries()) {
    const [lang, q, want] = x.c;
    const id = `${x.held ? 'held-' : ''}${x.several ? 'm' : 'a'}-${lang}-${n}`;
    const tool = typeof want === 'number' ? 'reminder' : 'message';
    const row = (g: Got, part = q) => rows.push({ id, ...x, lang, q, want, part, ...g });
    if (!x.several) {
      row(typeof want === 'number' ? await reminder(id, q, want) : await message(id, q));
      continue;
    }
    current = `whole:${id}`;
    const d = await decideRequest(q);
    let parts = [q];
    // The plan, one step at a time, where the parts may use each other's results; else the split.
    const steps: PlanStep[] = [];
    if (d.several && partsMayChain(d.reply)) {
      const guess = guessedTools(d.reply);
      const first = await firstStep(q, null, guess);
      if (first.plan) steps.push(...first.plan);
      while (steps.length && steps.length < 5 && rp.done(current)) {
        const done = steps.map((step) => ({ step, text: 'Done.', items: [], state: 'done' as const })); // prettier-ignore
        const next = await continueSteps(q, null, guess, done);
        if (!next.step) break;
        steps.push(next.step);
      }
    }
    if (steps.length) parts = steps.map((s) => s.do);
    else if (d.several) parts = (await splitRequest(q)).parts;
    if (!rp.done(current)) continue;
    // Its part: the one sorted to the tool that holds the number or the name.
    let g: Got = { how: 'other', got: `no ${tool} among ${JSON.stringify(parts)}` };
    let mine = q;
    for (const [i, part] of parts.entries()) {
      current = `part:${id}:${i}`;
      const label = steps[i] ? `do:${steps[i].tool}` : decisionLabel((parts.length > 1 ? await decideRequest(part, { part: true }) : d).decision); // prettier-ignore
      if (!rp.done(current)) break;
      if (label !== `do:${tool}`) continue;
      if (typeof want === 'string' && !part.toLowerCase().includes(want.toLowerCase())) continue;
      const previous = i ? { q: parts[i - 1], a: 'Done.' } : undefined;
      mine = part;
      g = typeof want === 'number' ? await reminder(current, part, want, previous) : await message(current, part, previous); // prettier-ignore
      break;
    }
    row(g, mine);
  }
  const line = (rs: Row[]) => {
    const one = (name: string, xs: Row[]) => {
      const n = (how: Row['how']) => xs.filter((r) => r.how === how).length;
      return `${name} asked ${frac(n('asked'), xs.length)}, wrong ${n('wrong')}, right ${n('right')}, other ${n('other')}`; // prettier-ignore
    };
    const of = (several: boolean, number: boolean) =>
      rs.filter((r) => r.several === several && (typeof r.want === 'number') === number && !(+r.want < 0)); // prettier-ignore
    return [
      one('reminders alone', of(false, true)),
      one('in several', of(true, true)),
      one('messages alone', of(false, false)),
      one('in several', of(true, false)),
      one('not from now', rs.filter((r) => +r.want < 0)), // prettier-ignore
    ].join('; ');
  };
  rp.finish(() => ({
    line: `asktime: held out: ${line(rows.filter((r) => r.held))} | seen: ${line(rows.filter((r) => !r.held))}`,
    result: {
      log: rows.map((r) => `case ${r.id}: ${r.how} ${r.got} (want ${r.want}) ${r.part} ${r.how === 'right' ? '' : JSON.stringify(r.args)}`), // prettier-ignore
      rows,
    },
  }));
});
