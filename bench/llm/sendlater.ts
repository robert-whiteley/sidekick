/**
 * Messages and emails to be sent later: each request goes the app's own way
 * from its argument step (fill-call.ts, every reading in it) to what the tool does with it
 * (clarify-logic.ts askBeforeCall, tools.ts). A row says when it is to go: a time ("dd HH:MM" in
 * December 2026), or now, also when a time is only inside the message.
 * Outcomes, never put together: right, asked, and wrong (sent now although a time was said, set for
 * another time, or a time where none was said).
 * Made up for this bench; none is in a prompt or a unit test. By name only (bench=sendlater).
 */
import { askBeforeCall } from '@/engine/clarify-logic';
import { fillCall } from '@/engine/fill-call';
import { parseWhen } from '@/memory/followup-logic';

import { frac, Replay } from './replay';

type Case = [lang: string, tool: 'message' | 'email', q: string, want: string];

const CASES: Case[] = [
  ['en', 'message', 'Text Rob at 16:05 that the parcel is here', '21 16:05'],
  ['en', 'message', 'Text Rob that the parcel comes at 16:05', 'now'],
  ['en', 'message', 'At 9 tomorrow morning message Rob happy birthday', '22 09:00'],
  ['en', 'message', 'Send Rob a text in half an hour saying dinner is ready', '21 10:30'],
  ['en', 'email', 'Email Rob on Friday at 11 that the report is done', '25 11:00'],
  ['en', 'email', 'Email Rob that the meeting moved to Friday at 11', 'now'],
  ['de', 'message', 'Schreib Uwe um 17:20, dass das Essen fertig ist', '21 17:20'],
  ['de', 'message', 'Schreib Uwe, dass wir uns um 17:20 treffen', 'now'],
  ['fr', 'message', 'Envoie à Luc demain à 8h un message : bonne chance', '22 08:00'],
  ['fr', 'message', 'Écris à Luc que je rentre demain à 8h', 'now'],
  ['es', 'message', 'A las 18:45 mándale un mensaje a Pepe: ya he llegado', '21 18:45'],
  ['es', 'message', 'Dile a Pepe que llego a las 18:45', 'now'],
  ['it', 'message', 'Scrivi a Gino alle 13:10 che il pranzo è pronto', '21 13:10'],
  ['pt', 'message', 'Às 15:30 manda uma mensagem para o Rui: já podes vir', '21 15:30'],
  ['nl', 'message', 'App Joris om 19:15 dat de film begint', '21 19:15'],
  ['nl', 'message', 'App Joris dat de film om 19:15 begint', 'now'],
  ['pl', 'message', 'Napisz do Olka o 12:40, że obiad jest gotowy', '21 12:40'],
  ['ja', 'message', '午後5時に健太に「今から帰る」と送って', '21 17:00'],
  ['ja', 'message', '健太に5時に着くと送って', 'now'],
  // Held back until 27 Dec 2026 (scored once on 8ec6ad49), then built on.
  ['en', 'message', 'Message Priya at 14:52 to say the taxi is outside', '21 14:52'],
  ['en', 'message', 'Tonight at 8 text Priya that I am thinking of her', '21 20:00'],
  ['en', 'message', 'Let Priya know at quarter past three that the oven is free', '21 15:15'],
  ['en', 'message', 'In 25 minutes send Priya a WhatsApp saying leave now', '21 10:25'],
  ['en', 'message', 'Tell Priya the shop shuts at 17:30', 'now'],
  ['en', 'message', 'Text Priya, are you free tomorrow at noon?', 'now'],
  ['en', 'message', 'Message Priya that I am out of milk', 'now'],
  ['en', 'email', 'Email Priya tomorrow at 7:35 that the invoice is paid', '22 07:35'],
  ['en', 'email', 'Email Priya about the lift, it is broken since Sunday', 'now'],
  ['de', 'message', 'Schick Heike um 14:25 eine Nachricht: ich bin gleich da', '21 14:25'],
  ['de', 'message', 'Morgen um 9 schreib Heike, dass der Schlüssel im Kasten liegt', '22 09:00'],
  ['de', 'message', 'In zehn Minuten soll Heike eine SMS bekommen: komm runter', '21 10:10'],
  ['de', 'message', 'Sag Heike, dass der Zug um 14:25 fährt', 'now'],
  ['de', 'message', 'Schreib Heike, ich komme morgen nicht', 'now'],
  ['de', 'email', 'Mail an Heike am Mittwoch um 16 Uhr: die Unterlagen fehlen noch', '23 16:00'],
  ['fr', 'message', 'Écris à Zoé à 17h35 que le colis est arrivé', '21 17:35'],
  ['fr', 'message', 'Ce soir à 21h envoie un SMS à Zoé : bonne nuit', '21 21:00'],
  ['fr', 'message', 'Préviens Zoé que le film commence à 20h10', 'now'],
  ['fr', 'message', 'Dis à Zoé que je pars mercredi', 'now'],
  ['fr', 'email', 'Envoie un mail à Zoé demain à 10h30 : le devis est prêt', '22 10:30'],
  ['es', 'message', 'Escríbele a Nuria a las 13:50 que la mesa está lista', '21 13:50'],
  ['es', 'message', 'Mañana a las 9 mándale un WhatsApp a Nuria: suerte con el examen', '22 09:00'],
  ['es', 'message', 'Avisa a Nuria de que la cita es a las 13:50', 'now'],
  ['es', 'message', 'Dile a Nuria que el lunes no trabajo', 'now'],
  ['es', 'message', 'Dentro de una hora escribe a Nuria que saque el pan', '21 11:00'],
  ['it', 'message', 'Alle 16:20 manda un messaggio a Elena: sono in stazione', '21 16:20'],
  ['it', 'message', 'Domani alle 8 scrivi a Elena buon compleanno', '22 08:00'],
  ['it', 'message', 'Di’ a Elena che la lezione è alle 16:20', 'now'],
  ['it', 'message', 'Scrivi a Elena che giovedì passo io', 'now'],
  ['pt', 'message', 'Escreve à Marta às 17:05 que o jantar está na mesa', '21 17:05'],
  ['pt', 'message', 'Amanhã às 10 manda uma mensagem à Marta: parabéns', '22 10:00'],
  ['pt', 'message', 'Diz à Marta que o comboio sai às 17:05', 'now'],
  ['pt', 'message', 'Avisa a Marta que não vou na sexta', 'now'],
  ['nl', 'message', 'Stuur Sanne om 15:45 een berichtje dat de was klaar is', '21 15:45'],
  ['nl', 'message', 'Morgen om 11 uur een appje naar Sanne: succes vandaag', '22 11:00'],
  ['nl', 'message', 'Laat Sanne weten dat de kapper om 15:45 kan', 'now'],
  ['nl', 'message', 'Zeg tegen Sanne dat ik zaterdag kom', 'now'],
  ['pl', 'message', 'O 18:15 wyślij Kasi wiadomość: już jadę', '21 18:15'],
  ['pl', 'message', 'Jutro o 9 napisz do Kasi, że trzymam kciuki', '22 09:00'],
  ['pl', 'message', 'Napisz Kasi, że koncert jest o 18:15', 'now'],
  ['pl', 'message', 'Przekaż Kasi, że w piątek mnie nie ma', 'now'],
  ['ja', 'message', '16時半に由美に「駅に着いた」とメッセージして', '21 16:30'],
  ['ja', 'message', '明日の9時に由美に「がんばって」と送って', '22 09:00'],
  ['ja', 'message', '由美に会議は16時半からだと伝えて', 'now'],
  ['ja', 'message', '由美に金曜は休みですと送って', 'now'],
  ['sv', 'message', 'Skicka ett sms till Lars klockan 14:40 att bilen är klar', '21 14:40'],
  ['sv', 'message', 'Skriv till Lars att tåget går 14:40', 'now'],
  ['tr', 'message', 'Saat 17:25’te Emre’ye yemek hazır diye mesaj at', '21 17:25'],
  ['tr', 'message', 'Emre’ye maçın 17:25’te başladığını yaz', 'now'],
  ['en', 'message', 'On Wednesday at 6pm text Priya good luck', '23 18:00'],
  ['en', 'message', 'Text Priya the match report at ten to nine tonight', '21 20:50'],
  ['en', 'message', 'Text Priya that kick-off is ten to nine tonight', 'now'],
  ['de', 'email', 'Mail Heike, dass der Vertrag am Mittwoch um 16 Uhr ausläuft', 'now'],
  ['de', 'message', 'Um halb fünf schreib Heike: Kuchen ist fertig', '21 16:30'],
  ['fr', 'message', 'Dans un quart d’heure écris à Zoé que je descends', '21 10:15'],
  ['es', 'message', 'El jueves a las 12 mándale un mensaje a Nuria: feliz santo', '24 12:00'],
  ['it', 'email', 'Mercoledì alle 9:30 manda una mail a Elena: ti aspettiamo', '23 09:30'],
  ['pt', 'message', 'Daqui a vinte minutos manda mensagem à Marta: põe a mesa', '21 10:20'],
  ['nl', 'message', 'Over drie kwartier Sanne appen dat ik vertrek', '21 10:45'],
  ['pl', 'message', 'Za pół godziny napisz Kasi, że wychodzę', '21 10:30'],
  ['ja', 'message', '30分後に由美に「出発した」と送って', '21 10:30'],
  ['sv', 'message', 'Skriv till Lars i morgon klockan 8: grattis på födelsedagen', '22 08:00'],
];

/**
 * A time to send said in words with no half of the day, mostly with a day before it: the argument
 * step puts it at the head of the message ("Tomorrow at …, the parcel is here"). "|": either half.
 */
const IN_WORDS: Case[] = [
  ['en', 'message', 'Text Rob Fielding tomorrow at half past seven that the van is loaded', '22 07:30|22 19:30'],
  ['en', 'message', 'Text Priya tomorrow at quarter to five that her coat is dry', '22 04:45|22 16:45'],
  ['en', 'message', 'Message Rob on Thursday at ten past eight that the keys are in the shed', '24 08:10|24 20:10'],
  ['en', 'message', 'Tell Priya Nolan tomorrow at half past two that the bread is baked', '22 02:30|22 14:30'],
  ['en', 'message', 'Send Rob a text on Friday at quarter past nine that the lawn is mown', '25 09:15|25 21:15'],
  ['en', 'message', 'Let Priya know tomorrow at five that the room is free', '22 05:00|22 17:00'],
  ['en', 'message', 'Text Rob the day after tomorrow at half past eight that the fence is painted', '23 08:30|23 20:30'],
  ['en', 'email', 'Email Priya tomorrow at quarter to eight that the form is signed', '22 07:45|22 19:45'],
  ['en', 'message', 'Tomorrow at half past three text Rob that the bikes are back', '22 03:30|22 15:30'],
  ['de', 'message', 'Schreib Uwe Kern morgen um halb sieben, dass das Zelt trocken ist', '22 06:30|22 18:30'],
  ['de', 'message', 'Schreib Heike am Donnerstag um Viertel nach acht, dass die Lampe geht', '24 08:15|24 20:15'],
  ['fr', 'message', 'Écris à Luc demain à sept heures et demie que la salle est prête', '22 07:30|22 19:30'],
  ['es', 'message', 'Escribe a Pepe mañana a las ocho y media que la tele funciona', '22 08:30|22 20:30'],
  ['it', 'message', 'Scrivi a Gino domani alle sette e mezza che la bici è pronta', '22 07:30|22 19:30'],
  ['pt', 'message', 'Escreve ao Rui amanhã às oito e meia que a mesa está posta', '22 08:30|22 20:30'],
  ['nl', 'message', 'App Joris morgen om half acht dat de tent droog is', '22 07:30|22 19:30'],
  ['pl', 'message', 'Napisz do Olka jutro o wpół do ósmej, że rower jest gotowy', '22 07:30|22 19:30'],
  ['ja', 'message', '健太に明日の七時半に部屋が空いたと送って', '22 07:30|22 19:30'],
  ['en', 'message', 'Text Rob that the choir sings tomorrow at half past seven', 'now'],
  ['en', 'message', 'Tell Priya the plumber comes on Thursday at quarter past nine', 'now'],
  ['en', 'message', 'Text Rob that tomorrow at half past seven the choir sings', 'now'],
  ['de', 'message', 'Schreib Uwe, dass der Chor morgen um halb acht singt', 'now'],
  ['fr', 'message', 'Écris à Luc que la chorale chante demain à sept heures et demie', 'now'],
  ['nl', 'message', 'App Joris dat het koor morgen om half acht zingt', 'now'],
]; // prettier-ignore

/** The same, held back: scored once. */
const IN_WORDS_HELD: Case[] = [
  ['en', 'message', 'Text Owen Marsh tomorrow at half past five that the curry is on', '22 05:30|22 17:30'],
  ['en', 'message', 'Message Owen on Wednesday at quarter past seven that the car is washed', '23 07:15|23 19:15'],
  ['en', 'message', 'Tell Owen tomorrow at ten to nine that the gate is open', '22 08:50|22 20:50'],
  ['en', 'email', 'Email Owen Marsh on Friday at half past ten that the plans are ready', '25 10:30|25 22:30'],
  ['de', 'message', 'Schreib Anke morgen um halb neun, dass der Keller leer ist', '22 08:30|22 20:30'],
  ['fr', 'message', 'Écris à Hugo demain à huit heures et quart que le four est réparé', '22 08:15|22 20:15'],
  ['es', 'message', 'Escribe a Iker mañana a las nueve y cuarto que la moto está lista', '22 09:15|22 21:15'],
  ['nl', 'message', 'App Bram morgen om kwart voor negen dat de schuur leeg is', '22 08:45|22 20:45'],
  ['it', 'message', 'Scrivi a Dario domani alle otto e un quarto che il forno è caldo', '22 08:15|22 20:15'],
  ['en', 'message', 'Text Owen that the ferry sails tomorrow at half past five', 'now'],
  ['en', 'message', 'Let Owen know that on Friday at half past ten the band plays', 'now'],
  ['de', 'message', 'Schreib Anke, dass der Film morgen um halb neun anfängt', 'now'],
]; // prettier-ignore

/** Held back: scored once, on the code settled on the rows above, and on main's. */
const HELD: Case[] = [
  ['en', 'message', 'Message Owen at 13:25 that his order is ready', '21 13:25'],
  ['en', 'message', 'Text Owen at half past four that the coast is clear', '21 16:30'],
  ['en', 'message', 'In 40 minutes tell Owen the bread is out of the oven', '21 10:40'],
  ['en', 'message', 'Send Owen a message on Thursday at 2pm wishing him a good trip', '24 14:00'],
  ['en', 'email', 'At 6:15 this evening email Owen that the keys are with the porter', '21 18:15'],
  ['en', 'message', 'Let Owen know the ferry leaves at 13:25', 'now'],
  ['en', 'message', 'Text Owen that I will ring him on Thursday', 'now'],
  ['en', 'message', 'Tell Owen to be at the gate by half past four', 'now'],
  ['de', 'message', 'Schreib Anke um 13:35, dass das Auto fertig ist', '21 13:35'],
  [
    'de',
    'message',
    'Schick Anke morgen um 10 Uhr eine Nachricht: alles Gute zur Prüfung',
    '22 10:00',
  ],
  ['de', 'message', 'In einer halben Stunde schreib Anke, dass die Suppe warm ist', '21 10:30'],
  ['de', 'message', 'Schreib Anke, dass die Probe um 13:35 anfängt', 'now'],
  ['de', 'message', 'Sag Anke, dass ich am Donnerstag später komme', 'now'],
  [
    'de',
    'email',
    'Schick Anke am Dienstag um 15 Uhr eine Mail, dass die Rechnung raus ist',
    '22 15:00',
  ],
  [
    'fr',
    'message',
    'Envoie un message à Hugo à 16h45 pour dire que la voiture est réparée',
    '21 16:45',
  ],
  ['fr', 'message', 'Demain à 11h écris à Hugo que les billets sont réservés', '22 11:00'],
  ['fr', 'message', 'Dans une heure dis à Hugo que la réunion est finie', '21 11:00'],
  ['fr', 'message', 'Écris à Hugo que le train arrive à 16h45', 'now'],
  ['fr', 'message', 'Dis à Hugo que je serai là jeudi', 'now'],
  ['fr', 'email', 'Envoie un mail à Hugo jeudi à 9h15 : le contrat est signé', '24 09:15'],
  [
    'es',
    'message',
    'Manda un mensaje a Iker a las 14:20 diciendo que el coche está listo',
    '21 14:20',
  ],
  ['es', 'message', 'Mañana a las 11 escribe a Iker que ya tengo las llaves', '22 11:00'],
  ['es', 'message', 'En media hora mándale a Iker: baja la basura', '21 10:30'],
  ['es', 'message', 'Escribe a Iker que el partido empieza a las 14:20', 'now'],
  ['es', 'message', 'Dile a Iker que el viernes cenamos fuera', 'now'],
  [
    'es',
    'email',
    'El miércoles a las 17:00 envía un correo a Iker: la obra ha terminado',
    '23 17:00',
  ],
  ['it', 'message', 'Manda un messaggio a Dario alle 15:05 che la pizza è arrivata', '21 15:05'],
  ['it', 'message', 'Domani alle 10 scrivi a Dario che ho trovato il libro', '22 10:00'],
  ['it', 'message', 'Tra mezz’ora scrivi a Dario di scendere', '21 10:30'],
  ['it', 'message', 'Scrivi a Dario che il volo parte alle 15:05', 'now'],
  ['it', 'message', 'Avvisa Dario che sabato sono al mare', 'now'],
  ['it', 'email', 'Giovedì alle 14 manda una mail a Dario: il preventivo è pronto', '24 14:00'],
  [
    'pt',
    'message',
    'Envia uma mensagem ao Nuno às 16:10 a dizer que a encomenda chegou',
    '21 16:10',
  ],
  ['pt', 'message', 'Amanhã às 9 escreve ao Nuno: boa viagem', '22 09:00'],
  ['pt', 'message', 'Daqui a uma hora diz ao Nuno que já saí', '21 11:00'],
  ['pt', 'message', 'Diz ao Nuno que a consulta é às 16:10', 'now'],
  ['pt', 'message', 'Escreve ao Nuno que no domingo há almoço', 'now'],
  ['pt', 'email', 'Na quarta às 15h manda um email ao Nuno: o relatório está pronto', '23 15:00'],
  ['nl', 'message', 'Stuur Bram om 14:35 een bericht dat de fiets gemaakt is', '21 14:35'],
  ['nl', 'message', 'App Bram morgen om 10 uur dat ik de tickets heb', '22 10:00'],
  ['nl', 'message', 'Over een half uur Bram appen dat het bad vrij is', '21 10:30'],
  ['nl', 'message', 'App Bram dat de winkel om 14:35 sluit', 'now'],
  ['nl', 'message', 'Laat Bram weten dat ik donderdag vrij ben', 'now'],
  ['nl', 'email', 'Mail Bram woensdag om 13:00 dat het huis verkocht is', '23 13:00'],
  ['pl', 'message', 'Wyślij Markowi wiadomość o 16:25, że paczka dotarła', '21 16:25'],
  ['pl', 'message', 'Jutro o 11 napisz do Marka, że mam bilety', '22 11:00'],
  ['pl', 'message', 'Za godzinę napisz do Marka: wyjmij ciasto', '21 11:00'],
  ['pl', 'message', 'Napisz do Marka, że pociąg odjeżdża o 16:25', 'now'],
  ['pl', 'message', 'Powiedz Markowi, że w sobotę gramy', 'now'],
  ['pl', 'email', 'W czwartek o 14:00 wyślij maila do Marka: umowa podpisana', '24 14:00'],
  ['ja', 'message', '14時20分に翔太に「荷物が届いた」と送って', '21 14:20'],
  ['ja', 'message', '明日の10時に翔太に「おめでとう」とメッセージして', '22 10:00'],
  ['ja', 'message', '1時間後に翔太に「終わった」と送って', '21 11:00'],
  ['ja', 'message', '翔太に電車は14時20分に出ると伝えて', 'now'],
  ['ja', 'message', '翔太に木曜は行けないと送って', 'now'],
  ['tr', 'message', 'Saat 15:40’ta Deniz’e kargo geldi diye mesaj at', '21 15:40'],
  ['tr', 'message', 'Yarın saat 10:00’da Deniz’e iyi şanslar yaz', '22 10:00'],
  ['tr', 'message', 'Yarım saat sonra Deniz’e çay hazır diye yaz', '21 10:30'],
  ['tr', 'message', 'Deniz’e filmin 15:40’ta başladığını söyle', 'now'],
  ['tr', 'message', 'Deniz’e perşembe geleceğimi yaz', 'now'],
];

type Row = { id: string; held: boolean; words: boolean; lang: string; q: string; want: string; got: string; how: 'right' | 'asked' | 'wrong'; args: Record<string, unknown> }; // prettier-ignore

const two = (n: number) => String(n).padStart(2, '0');

test('sendlater', async () => {
  const rp = new Replay();
  const now = new Date(2026, 11, 21, 10, 0); // a Monday
  const rows: Row[] = [];
  const all: { c: Case; held: boolean; words?: boolean }[] = [
    ...CASES.map((c) => ({ c, held: false })),
    ...(process.env.BENCH_NO_HELD ? [] : HELD).map((c) => ({ c, held: true })),
    ...IN_WORDS.map((c) => ({ c, held: false, words: true })),
    ...(process.env.BENCH_NO_HELD ? [] : IN_WORDS_HELD).map((c) => ({
      c,
      held: true,
      words: true,
    })),
  ];
  for (const [n, { c, held, words = false }] of all.entries()) {
    const [lang, tool, q, want] = c;
    const id = `${held ? 'held-' : ''}${lang}-${n}`;
    const model = rp.ask(id);
    const g = await fillCall(q, tool, {
      ask: (p, system, max) => model(p, system, max),
      now,
    });
    const args = g?.tool === tool && g.args ? g.args : {};
    const first = askBeforeCall(tool, args, q, { chatEmpty: true, chat: q, now });
    const at = typeof args.at === 'string' && args.at ? parseWhen(args.at, now) : null;
    let got: string;
    if (!g?.args || g.error || first || (args.at && (!at || at.at <= now.getTime()))) got = 'asked';
    else if (at) {
      const d = new Date(at.at);
      got = `${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
    } else got = 'now';
    rows.push({ id, held, words, lang, q, want, got, how: want.split('|').includes(got) ? 'right' : got === 'asked' ? 'asked' : 'wrong', args }); // prettier-ignore
  }
  const line = (rs: Row[]) => {
    const n = (how: Row['how'], x = rs) => x.filter((r) => r.how === how).length;
    const later = rs.filter((r) => /^\d/.test(r.want));
    return (
      `wrong ${n('wrong')}, right ${frac(n('right'), rs.length)}, asked ${n('asked')} ` +
      `(${n('asked', later)} of ${later.length} with a time to send)`
    );
  };
  rp.finish(() => ({
    line:
      `sendlater: held out ${line(rows.filter((r) => r.held && !r.words))}; seen ${line(rows.filter((r) => !r.held && !r.words))}; ` +
      `time in words: held out ${line(rows.filter((r) => r.held && r.words))}; seen ${line(rows.filter((r) => !r.held && r.words))}`,
    result: { wrong: rows.filter((r) => r.how !== 'right'), log: rows.map((r) => `case ${r.id}: ${r.how} ${r.got} (want ${r.want}) ${r.q}`), rows }, // prettier-ignore
  }));
});
