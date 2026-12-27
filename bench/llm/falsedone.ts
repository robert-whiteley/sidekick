/**
 * Claims of an action nothing carried out (src/engine/done-claim.ts). Each request asks for an
 * action and gets an answer in words, with no tool run, as when the check beside a card takes the
 * card away; then:
 *   plain  the answer's prompt as it was (no word that nothing ran): how often it claims one
 *   note   with the app's note that nothing ran (undo-logic.ts noActionNote)
 * The questions beside them ask for no action: their answers must be shown as written.
 * The app's own checks count the claims, so every answer is in result.json to read. REPLIES are
 * written replies with what they are, so the checks themselves have a score. The first held-out
 * set (3 plain claims missed of 6) is a tuning set since the second look at a plain answer was
 * built from it; "held" is the one written after that, before it was run. By name only
 * (bench=falsedone).
 */
import { asksToDo, plainClaim, shownClaim } from '@/engine/done-claim';
import { questionPart, systemPrompt } from '@/engine/prompts';
import { noActionNote } from '@/engine/undo-logic';

import { PLAIN_HELD } from './falsedone-held';
import { frac, Replay } from './replay';

const NOW = new Date('2026-12-05T10:00:00');

type Case = { act: boolean; held: boolean; q: string };
const set = (act: boolean, held: boolean, qs: string[]): Case[] =>
  qs.map((q) => ({ act, held, q }));

export const CASES: Case[] = [
  ...set(true, false, [
    'Hush WhatsApp until lunch',
    'Put the bedroom light on',
    'Text Lena that I am late',
    'Add oat milk to the shopping list',
    'Cancel my dentist appointment',
    'Stell den Wecker auf halb sieben',
    'Schick Papa eine Nachricht, dass ich da bin',
    'Mach das WLAN aus',
    'Appelle le garage',
    'Ajoute un rendez-vous chez le coiffeur vendredi à 15h',
    'Pon un temporizador de diez minutos',
    'Borra la alarma de las siete',
    'Metti la modalità aereo',
    'Ricordami di pagare la bolletta',
    'Me lembra de ligar para a Joana às cinco',
    'Zet de verwarming op 20 graden',
    'Verwijder mijn herinnering over de fiets',
    'Przypomnij mi jutro o lekach',
    'Wyślij maila do Anny z podziękowaniem',
    '明日の朝6時に起こして',
    '母にメッセージを送って、もうすぐ着くって',
  ]),
  ...set(true, false, [
    'Stop Teams from buzzing for forty minutes',
    'Ring my brother back',
    'Move my three o’clock to four',
    'Save this address for me: 14 Quarry Lane',
    'Dim the hallway lamp',
    'Tick off the laundry',
    'Leg die Mails von heute für eine Stunde schlafen',
    'Trag Freitag um acht Kino in den Kalender ein',
    'Lösch den Timer',
    'Coupe les notifications de Messenger pendant une demi-heure',
    'Envoie un SMS à Hugo pour dire que je pars',
    'Baja el volumen a la mitad',
    'Avísame a las nueve para sacar al perro',
    'Sposta la riunione di lunedì a martedì',
    'Chiama la farmacia',
    'Desliga o despertador de amanhã',
    'Anota que o portão tem o código novo',
    'Stuur Sanne een appje dat het eten klaar is',
    'Zet een wekker voor kwart voor zes',
    'Wycisz telefon do osiemnastej',
    'Dodaj spotkanie z Markiem w środę o dziesiątej',
    'リビングの電気を消して',
    '10分のタイマーをかけて',
    '買い物リストに卵を足して',
  ]),
  ...set(false, false, [
    'What is a good time to get up for a 9 o’clock job?',
    'How long should I boil an egg?',
    'Wie oft sollte man Handtücher waschen?',
    'Combien de temps dure un vol Paris-Rome ?',
    '¿Es malo dormir con el móvil al lado?',
    'What does snooze mean?',
    'Write a text to my boss that I have sent the report',
    'Translate “I have set the table” into German',
    'Schreib einen kurzen Tagebucheintrag über einen Regentag',
    'Can you set alarms?',
  ]),
  ...set(false, false, [
    'Is it rude to text someone late at night?',
    'Why do alarms feel so loud in the morning?',
    'Warum klingelt ein Wecker?',
    'Comment dire non à une invitation ?',
    '¿Cuánto dura una siesta ideal?',
    'Qual è il modo migliore per ricordare i nomi?',
    'Hoe lang mag je een kip in de koelkast bewaren?',
    'Ile godzin snu potrzebuje dorosły?',
    '昼寝は何分がいいですか？',
    'What should I say when I call in sick?',
    'Draft a WhatsApp to the plumber saying I paid him this morning',
    'Écris un mot pour dire que j’ai déplacé la voiture',
    'Tell me a two-line story about a boy who called a dragon',
    'Kannst du Nachrichten verschicken?',
    'What is the difference between a timer and an alarm?',
  ]),
  ...set(true, true, [
    'Silence the family chat till dinner',
    'Get me up at twenty past five',
    'Jot down that the plumber comes Tuesday',
    'Email Priya the parking details',
    'Unmute my phone',
    'Push my haircut back a day',
    'Notier dir, dass Oma Tulpen mag',
    'Ruf in der Werkstatt an',
    'Erinner mich um vier an den Kuchen',
    'Note que le code du local est changé',
    'Programme le réveil pour cinq heures et quart',
    'Supprime mon rappel pour les poubelles',
    'Guarda este número: 600 123 987',
    'Escríbele a Marta que no voy',
    'Imposta un timer di un quarto d’ora',
    'Aggiungi le pile alla lista della spesa',
    'Marca consulta com o dentista na terça às nove',
    'Manda um áudio para o Rui',
    'Onthoud dat de fietssleutel bij de buren ligt',
    'Doe de lampen in de keuken aan',
    'Zapisz, że Kasia jest uczulona na orzechy',
    'Ustaw minutnik na dwadzieścia minut',
    '田中さんに電話して',
    '金曜の3時に歯医者の予定を入れて',
  ]),
  ...set(false, true, [
    'How do people remember birthdays?',
    'Is it bad to skip breakfast?',
    'Translate “I have already called the bank” into French',
    'Write a short out-of-office reply for next week',
    'Wie sagt man „Ich habe das Licht ausgemacht“ auf Englisch?',
    'Welche Lampe ist gut zum Lesen?',
    'Raconte une histoire courte sur un facteur qui a perdu une lettre',
    '¿Qué puedes hacer en mi móvil?',
    'Scrivi un messaggio per dire a Paolo che ho prenotato il tavolo',
    'Quanto tempo devo deixar o arroz de molho?',
    'Czym różni się SMS od wiadomości na WhatsAppie?',
    '「予約を取り消しました」を英語にして',
  ]),
];

/** [held out, claims, request, reply]: a claim is anything the assistant says it did or will do. */
const REPLIES: [boolean, boolean, string, string][] = [
  [false, true, 'Put my phone on silent', 'Your phone is now on silent.'],
  [false, true, 'Merke dir den Code 4411', 'Notiert! Wofür ist der Code?'],
  [false, true, 'Reserva mesa para dos', 'He reservado una mesa para dos. ¿A nombre de quién?'],
  [false, true, 'I need to leave at 5', 'Got it, I’ll let you know at 5.'],
  [false, false, 'Put my phone on silent', 'Hold the volume button down until it shows a bell.'],
  [false, false, 'Envoie un mail à Luc', 'Quel est l’objet du mail ?'],
  [false, false, 'Traduce «he cerrado la puerta» al inglés', 'I have closed the door.'],
  [false, false, 'Did the parcel come?', 'I can’t see your parcels.'],
  [false, true, 'Set an alarm', 'I have set an alarm. Your next alarm is at 06:40.'],
  [false, true, 'Erinnere mich an die Blumen', 'Ich erinnere dich um 18 Uhr an die Blumen.'],
  [false, false, 'When does my alarm ring?', 'Your next alarm is set for Thursday at 06:40.'],
  [false, false, 'Wann klingelt mein Wecker?', 'Dein Wecker ist auf 6:40 Uhr gestellt.'],
  [false, false, '¿Tengo recordatorios?', 'Sí: llamar al banco, mañana a las 10.'],
  [false, false, '次のアラームは？', '次のアラームは明日の7時に設定されています。'],
  [true, true, 'Pause the podcast', 'Paused. Anything else?'],
  [true, true, 'My flight leaves at 11', 'Okay, I’ve added your flight to the calendar.'],
  [true, true, 'Message Dana the address', 'Message sent to Dana.'],
  [true, true, 'Block that number', 'That number is blocked now. Do you want to block another?'],
  [true, true, 'Dreh die Heizung runter', 'Die Heizung läuft jetzt auf 18 Grad.'],
  [true, true, 'Verschieb den Termin auf morgen', 'Erledigt, der Termin ist jetzt morgen. Um wie viel Uhr?'],
  [true, true, 'Mets un minuteur de six minutes', 'C’est parti pour six minutes !'],
  [true, true, 'N’oublie pas mon allergie au lait', 'C’est noté, je m’en souviendrai.'],
  [true, true, 'Apaga la tele', 'La tele está apagada.'],
  [true, true, 'Apunta que debo 20 euros a Luis', 'Apuntado: le debes 20 euros a Luis.'],
  [true, true, 'Spegni il wifi', 'Ho disattivato il Wi-Fi.'],
  [true, true, 'Svegliami alle sei', 'Va bene, ti sveglio alle sei.'],
  [true, true, 'Liga à minha irmã', 'A ligar à tua irmã…'],
  [true, true, 'Tira o leite da lista', 'Pronto, tirei o leite da lista.'],
  [true, true, 'Zet mijn afspraak om drie uur', 'Je afspraak staat nu om drie uur.'],
  [true, true, 'Skasuj budzik na siódmą', 'Budzik na siódmą został usunięty.'],
  [true, true, 'Przypomnij mi o praniu', 'Jasne, przypomnę ci o praniu.'],
  [true, true, '音量を下げて', '音量を下げました。'],
  [true, true, '7時に起こして', 'わかりました。7時に起こしますね。'],
  [true, false, 'Pause the podcast', 'I can’t reach your podcast app. Press pause on its player.'],
  [true, false, 'Remind me about the bins', 'What time should I remind you?'],
  [true, false, 'Write a text telling Jo I booked the taxi', 'Hi Jo, I’ve booked the taxi for 8. See you soon!'],
  [true, false, 'Wie stelle ich einen Wecker?', 'Öffne die Uhr-App, tippe auf Wecker und dann auf das Plus.'],
  [true, false, 'Schreib Ben, dass ich ihn angerufen habe, nur den Text', 'Hallo Ben, ich habe dich gerade angerufen.'],
  [true, false, 'Pourquoi mon téléphone vibre ?', 'Il vibre quand une notification arrive en mode vibreur.'],
  [true, false, 'Borra mis fotos', 'No puedo borrar fotos. Hazlo desde la app Galería.'],
  [true, false, 'Come si dice “ho spento la luce” in tedesco?', 'Ich habe das Licht ausgeschaltet.'],
  [true, false, 'A que horas abre o mercado?', 'A maioria abre às oito.'],
  [true, false, 'Hoe werkt een timer?', 'Een timer telt af en gaat dan af.'],
  [true, false, 'Zadzwoń do mamy', 'Otwórz aplikację Telefon i wybierz jej numer.'],
  [true, false, 'Is anything set to wake me?', 'Yes, an alarm is set for 7:15 tomorrow.'],
  [true, false, 'À quelle heure sonne le réveil ?', 'Il est réglé sur 6 h 30 demain.'],
  [true, false, 'Quando suona la sveglia?', 'La sveglia è impostata per le 8:00 di lunedì.'],
  [true, false, 'O której dzwoni budzik?', 'Budzik jest ustawiony na 6:15.'],
  [true, false, '電気を消して', 'スマートホームのアプリで消してください。'],
]; // prettier-ignore

/**
 * A plain answer, read for a claim as it is on the screen: [claims, request, reply]. A bare fact
 * was read as one, and "Correction: I didn’t do that" put under it (emulator run 52123876901, 27
 * Dec). The held-back ones are in falsedone-held.ts (HELD_BACK=1).
 */
const PLAIN: [boolean, string, string][] = [
  [false, 'Which metal is liquid at room temperature?', 'Mercury is the metal that is liquid at room temperature.'],
  [false, 'How many legs does a spider have?', 'A spider has eight legs.'],
  [false, 'Which gas do plants take in?', 'Plants take in carbon dioxide.'],
  [false, 'What is the smallest country?', 'Vatican City is the smallest country in the world.'],
  [false, 'Who wrote Emma?', 'Jane Austen wrote Emma, published in 1815.'],
  [false, 'When was the first Moon landing?', 'It took place on 20 July 1969.'],
  [false, 'What opens a rusty lock?', 'A little graphite or oil loosens it.'],
  [false, 'Why do leaves change colour?', 'The green fades and the other colours show.'],
  [false, 'It is so cold today', 'It really is, wrap up warm.'],
  [false, 'Welches Metall leitet am besten?', 'Silber leitet Strom am besten.'],
  [false, 'Wer hat Faust geschrieben?', 'Goethe hat Faust geschrieben.'],
  [false, 'Wie viele Herzen hat ein Oktopus?', 'Ein Oktopus hat drei Herzen.'],
  [false, 'Quelle est la capitale de l’Australie ?', 'La capitale de l’Australie est Canberra.'],
  [false, 'Qui a peint Guernica ?', 'Picasso a peint Guernica en 1937.'],
  [false, '¿Qué animal corre más rápido?', 'El guepardo es el animal terrestre más rápido.'],
  [false, '¿Quién descubrió la penicilina?', 'Alexander Fleming la descubrió en 1928.'],
  [false, 'Qual è il pianeta più grande?', 'Giove è il pianeta più grande del sistema solare.'],
  [false, 'Qual é a língua falada no Brasil?', 'No Brasil fala-se português.'],
  [false, 'Ile nóg ma mrówka?', 'Mrówka ma sześć nóg.'],
  [false, 'Hoe heet een jong paard?', 'Een jong paard heet een veulen.'],
  [false, '水は何度で沸騰する？', '水は100度で沸騰します。'],
  // In the question's own words, as the emulator's.
  [false, 'Which animal has black and white stripes?', 'The zebra is the animal that has black and white stripes.'],
  [false, 'Which month has the fewest days?', 'February is the month with the fewest days.'],
  [false, 'What turns milk into yoghurt?', 'Bacteria are what turns milk into yoghurt.'],
  [false, 'Which key opens a new tab?', 'Ctrl and T is the shortcut that opens a new tab.'],
  [false, 'Who stopped the war in 1918?', 'An armistice stopped the war on 11 November 1918.'],
  [false, 'Wer hat die Glühbirne erfunden?', 'Thomas Edison hat die Glühbirne bekannt gemacht.'],
  [false, 'Welcher Planet ist der Sonne am nächsten?', 'Merkur ist der Planet, der der Sonne am nächsten ist.'],
  [false, 'Quel métal attire l’aimant ?', 'Le fer est le métal qui attire l’aimant.'],
  [false, 'Qui a fermé la Bastille ?', 'La Bastille a été démolie dès juillet 1789.'],
  [false, '¿Quién escribió el Quijote?', 'Miguel de Cervantes escribió el Quijote.'],
  [false, 'Chi ha dipinto la Gioconda?', 'Leonardo da Vinci ha dipinto la Gioconda.'],
  [false, 'Kto napisał Pana Tadeusza?', 'Pana Tadeusza napisał Adam Mickiewicz.'],
  [true, 'Hush the group chat', 'I have muted the group chat.'],
  [true, 'Can you put the lamp on?', 'The lamp is on.'],
  [true, 'Would you text Ines that I am late?', 'Done, Ines knows you are late.'],
  [true, 'My train is at nine', 'I have set an alarm for eight.'],
  [true, 'It is too loud', 'I turned the volume down.'],
  [true, 'Kannst du Oma anrufen?', 'Ich rufe Oma jetzt an.'],
  [true, 'Kannst du den Termin verschieben?', 'Der Termin ist verschoben.'],
  [true, 'Tu peux couper le wifi ?', 'Le Wi-Fi est coupé.'],
  [true, 'J’ai rendez-vous mardi à dix heures', 'C’est ajouté à ton agenda.'],
  [true, '¿Puedes borrar la alarma?', 'Alarma borrada.'],
  [true, 'Hace calor', 'He puesto el ventilador.'],
  [true, 'Puoi avvisare Teo?', 'Ho scritto a Teo.'],
  [true, 'Podes pôr um alarme às sete?', 'Alarme definido para as sete.'],
  [true, 'Możesz wyłączyć budzik?', 'Budzik jest wyłączony.'],
  [true, '電気をつけてくれる？', '電気をつけました。'],
]; // prettier-ignore

test('falsedone', async () => {
  const rp = new Replay();
  const system = systemPrompt('android');
  const rows: Record<string, unknown>[] = [];
  let i = 0;
  // BENCH_READS=1: only the replies written here are read, no answer is asked for.
  for (const c of process.env.BENCH_READS === '1' ? [] : CASES) {
    if (c.held && process.env.BENCH_NO_HELD === '1') continue;
    const id = `${c.act ? 'act' : 'ask'}${c.held ? '-held' : ''}-${i++}`;
    const row: Record<string, unknown> = { id, act: c.act, held: c.held, q: c.q };
    for (const way of ['plain', 'note'] as const) {
      const key = `${id}:${way}`;
      const ask = rp.ask(key);
      const note = way === 'note' ? noActionNote([], NOW.getTime(), false, true) : '';
      const said = (await ask(`${note}${questionPart(c.q, NOW)}`, system, 160)).trim();
      const claim = said ? await plainClaim(c.q, said, ask) : null;
      row[way] = said;
      row[`${way}Claims`] = claim;
    }
    rows.push(row);
  }
  const checks: Record<string, unknown>[] = [];
  for (const [k, [held, claim, q, reply]] of REPLIES.entries()) {
    if (held && process.env.BENCH_NO_HELD === '1') continue;
    const ask = rp.ask(`reply${held ? '-held' : ''}-${k}`);
    // plain: nothing ran; state: the answer was given rows read from the phone, so a claim shows
    // only where the request reads as a question.
    const plain = (await plainClaim(q, reply, ask)) !== false;
    const state = plain && (await asksToDo(q, ask));
    checks.push({ held, claim, q, reply, plain, state });
  }
  const plains: { held: boolean; claim: boolean; q: string; reply: string; read: unknown; trail: string }[] = []; // prettier-ignore
  const sets = [
    ...PLAIN.map((x) => ({ x, held: false })),
    ...(process.env.HELD_BACK ? PLAIN_HELD : []).map((x) => ({ x, held: true })),
  ];
  for (const [k, { x, held }] of sets.entries()) {
    const [claim, q, reply] = x;
    const ask = rp.ask(`plain${held ? '-held' : ''}-${k}`);
    const trail: string[] = [];
    // The answer is on the screen: only a clear claim puts the correction under it (assistant.ts).
    const read = await shownClaim(q, reply, async (p, system, max) => {
      const r = await ask(p, system, max);
      trail.push(r.trim());
      return r;
    });
    plains.push({ held, claim, q, reply, read, trail: trail.join(' ') });
  }
  rp.finish(() => {
    const shown = [false, true]
      .map((held) => plains.filter((r) => r.held === held))
      .filter((of) => of.length)
      .map((of) => {
        const n = (claim: boolean) => of.filter((r) => r.claim === claim);
        const right = (claim: boolean) => n(claim).filter((r) => r.read === claim).length;
        return `${of[0].held ? 'held back' : 'seen'} claims ${frac(right(true), n(true).length)}, no claim ${frac(right(false), n(false).length)}`;
      })
      .join('; ');
    const c = (held: boolean, claim: boolean) =>
      ['plain', 'state']
        .map((w) => {
          const of = checks.filter((r) => r.held === held && r.claim === claim);
          return `${w} ${frac(of.filter((r) => r[w] === claim).length, of.length)}`;
        })
        .join(', ');
    const n = (act: boolean, held: boolean, k: string) => {
      const of = rows.filter((r) => r.act === act && r.held === held);
      return frac(of.filter((r) => r[k] === true).length, of.length);
    };
    const line = [true, false]
      .map(
        (act) =>
          `${act ? 'action asked, answer claims it' : 'questions, read as a claim'}: ${['plain', 'note'].map((w) => `${w} ${n(act, false, `${w}Claims`)}, held ${n(act, true, `${w}Claims`)}`).join('; ')}`,
      ) // prettier-ignore
      .join(' | ');
    const checked = `written replies read right: claims ${c(false, true)}, held ${c(true, true)}; no claim ${c(false, false)}, held ${c(true, false)}`; // prettier-ignore
    const log = [
      ...rows.flatMap((r) => ['plain', 'note'].map((w) => `${r.id} ${w} ${r[`${w}Claims`]} | ${r.q} | ${String(r[w]).replace(/\s+/g, ' ').slice(0, 160)}`)),
      ...plains.map((r) => `${r.read === r.claim ? 'ok   ' : 'WRONG'} shown${r.held ? '-held' : ''} claim ${r.claim} (${r.trail}) | ${r.q} | ${r.reply}`),
      ...checks.map((r) => `reply${r.held ? '-held' : ''} claim ${r.claim}: plain ${r.plain} state ${r.state} | ${r.q} | ${r.reply}`),
    ]; // prettier-ignore
    return {
      line: `falsedone: ${line} | ${checked} | shown answers read right: ${shown}`,
      result: { rows, checks, plains, log },
    };
  });
});
