/**
 * Reminders with their clock time in words, from the argument step to the time on the card
 * (spoken-when.ts): right, asked (the person is asked for the time) or wrong, never put together.
 * Beside them, reminders with no clock time at all, which must not be asked for one.
 * SECOND was held out until it showed four wrong days (23 Dec 2026: 3 wrong, 29 right, 10 asked of
 * 42), THIRD until it lost a day and an hour without asking (2 wrong, 23 right, 16 asked of 41), FOURTH until
 * the thing's own words were read as the date (3 wrong, 14 right, 14 asked of 31); all are tuning
 * since. HELD was written after those were fixed and is scored once. By name only (bench=remindertimes).
 */
import { cardOf } from './reminder-card';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn(), sidePromptCold: () => false, sidePromptState: () => 'kept' })); // prettier-ignore

/** Language, request, what the card may say ("|" between readings), as reminder-card.ts puts it. */
type Case = [string, string, string];

const SEEN: Case[] = [
  ['en', 'Nudge me at half eleven tonight to switch the oven off', '2026-12-22 23:30'],
  ['en', 'Remind me tomorrow at ten past six to ring the vet', '2026-12-23 06:10|2026-12-23 18:10'],
  ['en', 'Remind me to buy bread tomorrow', '2026-12-23 day'],
  ['de', 'Sag mir morgen früh um halb sieben, dass ich den Müll rausbringen soll', '2026-12-23 06:30'],
  ['de', 'Erinnere mich am Freitag an die Blumen', '2026-12-25 day'],
  ['fr', 'Fais-moi penser demain à midi et demi à appeler la crèche', '2026-12-23 12:30'],
  ['fr', 'Rappelle-moi samedi d’acheter du pain', '2026-12-26 day'],
  ['es', 'Que no se me olvide llamar a Inés mañana a las cinco y media de la tarde', '2026-12-23 17:30'],
  ['es', 'A diario a las nueve de la noche avísame de sacar al perro', 'daily 21:00'],
  ['it', 'Ricordami sabato di lavare la macchina', '2026-12-26 day'],
  ['nl', 'Iedere vrijdag om kwart voor vijf een seintje dat ik de vissen moet voeren', 'fri 16:45|fri 04:45'],
  ['ja', '明日の夕方六時半に薬局に行くって教えて', '2026-12-23 18:30'],
  ['ja', '土曜日に洗車するようリマインドして', '2026-12-26 day'],
]; // prettier-ignore

const SECOND: Case[] = [
  ['en', 'Remind me at quarter to nine this evening to call Priya back', '2026-12-22 20:45'],
  ['en', 'Remind me on Thursday at half two to pick up the parcel', '2026-12-24 14:30|2026-12-24 02:30'],
  ['en', 'Tomorrow at eleven in the morning remind me to defrost the chicken', '2026-12-23 11:00'],
  ['en', 'Remind me every Sunday at twenty past seven in the evening to ring Mum', 'sun 19:20'],
  ['en', 'Don’t let me forget the two parcels on Saturday', '2026-12-26 day'],
  ['de', 'Erinnere mich morgen um Viertel vor zwölf an die Apotheke', '2026-12-23 11:45|2026-12-23 23:45'],
  ['de', 'Erinnere mich heute Abend um halb elf an die Spülmaschine', '2026-12-22 22:30'],
  ['de', 'Am Donnerstag um zehn nach drei am Nachmittag muss ich Frau Kern anrufen, erinnere mich', '2026-12-24 15:10'],
  ['de', 'Erinnere mich übermorgen an den Paketschein', '2026-12-24 day'],
  ['fr', 'Rappelle-moi ce soir à dix heures moins le quart de sortir la pâte', '2026-12-22 21:45'],
  ['fr', 'Rappelle-moi jeudi à neuf heures et quart du matin d’appeler le garage', '2026-12-24 09:15'],
  ['fr', 'Demain à quinze heures trente, rappelle-moi de passer à la mairie', '2026-12-23 15:30'],
  ['fr', 'Rappelle-moi dimanche de téléphoner à Mamie', '2026-12-27 day'],
  ['es', 'Recuérdame el jueves a las diez y cuarto de la mañana pedir cita', '2026-12-24 10:15'],
  ['es', 'Recuérdame mañana a las siete menos cuarto de la tarde recoger el traje', '2026-12-23 18:45'],
  ['es', 'Recuérdame esta noche a las once cerrar el gas', '2026-12-22 23:00'],
  ['es', 'Recuérdame el domingo regar los geranios', '2026-12-27 day'],
  ['it', 'Ricordami domani alle tre e mezza del pomeriggio di chiamare l’idraulico', '2026-12-23 15:30'],
  ['it', 'Ricordami giovedì alle undici meno dieci di mattina della visita', '2026-12-24 10:50'],
  ['it', 'Ricordami stasera alle nove e un quarto di stendere i panni', '2026-12-22 21:15'],
  ['it', 'Ricordami domenica di comprare le pile', '2026-12-27 day'],
  ['pt', 'Lembra-me amanhã às oito e meia da manhã de levar o casaco', '2026-12-23 08:30'],
  ['pt', 'Me lembra na quinta às cinco e quinze da tarde de buscar a Bia', '2026-12-24 17:15'],
  ['pt', 'Me lembra hoje às dez para as onze da noite de desligar a máquina', '2026-12-22 22:50'],
  ['pt', 'Me lembra no sábado de comprar gelo', '2026-12-26 day'],
  ['nl', 'Herinner me morgenochtend om half tien aan de huisarts', '2026-12-23 09:30'],
  ['nl', 'Herinner me donderdagmiddag om kwart over drie aan het pakket', '2026-12-24 15:15'],
  ['nl', 'Herinner me vanavond om vijf voor tien aan de vaatwasser', '2026-12-22 21:55'],
  ['nl', 'Herinner me zondag aan de batterijen', '2026-12-27 day'],
  ['pl', 'Przypomnij mi jutro rano o wpół do dziesiątej o recepcie', '2026-12-23 09:30'],
  ['pl', 'Przypomnij mi w czwartek o kwadrans po czwartej po południu o paczce', '2026-12-24 16:15'],
  ['pl', 'Przypomnij mi dziś wieczorem o dziesiątej o zmywarce', '2026-12-22 22:00'],
  ['pl', 'Przypomnij mi w niedzielę o bateriach', '2026-12-27 day'],
  ['ja', '明日の朝八時半に傘を持っていくようリマインドして', '2026-12-23 08:30'],
  ['ja', '木曜日の午後四時十五分に荷物を受け取るよう知らせて', '2026-12-24 16:15'],
  ['ja', '今夜十一時に食洗機を止めるよう教えて', '2026-12-22 23:00'],
  ['ja', '日曜日に電池を買うようリマインドして', '2026-12-27 day'],
  ['tr', 'Yarın sabah dokuz buçukta bana ilacımı hatırlat', '2026-12-23 09:30'],
  ['tr', 'Bu akşam ona çeyrek kala bulaşık makinesini hatırlat', '2026-12-22 21:45'],
  ['sv', 'Påminn mig imorgon förmiddag klockan halv elva om paketet', '2026-12-23 10:30'],
  ['sv', 'Påminn mig ikväll kvart i tio om diskmaskinen', '2026-12-22 21:45'],
  ['sv', 'Påminn mig på torsdag om batterierna', '2026-12-24 day'],
]; // prettier-ignore

const THIRD: Case[] = [
  ['en', 'On Friday at quarter past eleven in the morning remind me to water the cactus', '2026-12-25 11:15'],
  ['en', 'Remind me tonight at ten to eleven to let the cat in', '2026-12-22 22:50'],
  ['en', 'Remind me every Monday at half past seven in the morning to put the bins out', 'mon 07:30'],
  ['en', 'Remind me on Sunday about the birthday card', '2026-12-27 day'],
  ['de', 'Sonntag um halb zwölf vormittags bitte an den Kuchen erinnern', '2026-12-27 11:30'],
  ['de', 'Erinnere mich jeden Mittwoch um Viertel nach acht am Abend ans Gießen', 'wed 20:15'],
  ['de', 'Erinnere mich heute Abend um zwanzig vor elf an die Heizung', '2026-12-22 22:40'],
  ['de', 'Erinnere mich übermorgen um neun Uhr morgens an den Termin', '2026-12-24 09:00'],
  ['de', 'Erinnere mich am Samstag an das Geschenkpapier', '2026-12-26 day'],
  ['fr', 'Après-demain à huit heures et demie du matin, rappelle-moi le dentiste', '2026-12-24 08:30'],
  ['fr', 'Rappelle-moi tous les jeudis à six heures moins dix du soir de sortir le chien', 'thu 17:50'],
  ['fr', 'Rappelle-moi ce soir à onze heures d’éteindre le sapin', '2026-12-22 23:00'],
  ['fr', 'Rappelle-moi vendredi d’envoyer la carte', '2026-12-25 day'],
  ['es', 'Pasado mañana a las nueve y veinte de la mañana recuérdame ir al taller', '2026-12-24 09:20'],
  ['es', 'Recuérdame todos los lunes a las ocho y media de la noche sacar el cartón', 'mon 20:30'],
  ['es', 'Recuérdame el sábado a las doce menos cuarto de la noche mirar el horno', '2026-12-26 23:45'],
  ['es', 'Recuérdame el viernes comprar turrón', '2026-12-25 day'],
  ['it', 'Dopodomani alle sette e venti di mattina ricordami il treno', '2026-12-24 07:20'],
  ['it', 'Ricordami ogni venerdì alle sei meno un quarto di sera di annaffiare', 'fri 17:45'],
  ['it', 'Ricordami stasera alle undici e mezza di chiudere il cancello', '2026-12-22 23:30'],
  ['it', 'Ricordami lunedì di chiamare la scuola', '2026-12-28 day'],
  ['pt', 'Me lembra na sexta às nove e meia da manhã de levar o bolo', '2026-12-25 09:30'],
  ['pt', 'Me lembra no domingo às vinte para as sete da noite de ligar para a vó', '2026-12-27 18:40'],
  ['pt', 'Lembra-me hoje às onze e um quarto da noite de fechar a janela', '2026-12-22 23:15'],
  ['pt', 'Me lembra na segunda de pagar o condomínio', '2026-12-28 day'],
  ['nl', 'Herinner me overmorgen om half negen ’s ochtends aan de tandarts', '2026-12-24 08:30'],
  ['nl', 'Herinner me elke dinsdag om tien voor acht ’s avonds aan de container', 'tue 19:50'],
  ['nl', 'Herinner me vanavond om kwart over elf aan de kerstboom', '2026-12-22 23:15'],
  ['nl', 'Herinner me vrijdag aan de taart', '2026-12-25 day'],
  ['pl', 'Pojutrze o ósmej piętnaście rano przypomnij mi o dentyście', '2026-12-24 08:15'],
  ['pl', 'Przypomnij mi w sobotę za dziesięć siódma wieczorem o telefonie do babci', '2026-12-26 18:50'],
  ['pl', 'Przypomnij mi dziś o wpół do jedenastej wieczorem o choince', '2026-12-22 22:30'],
  ['pl', 'Przypomnij mi w piątek o kartce', '2026-12-25 day'],
  ['ja', '明後日の午前九時二十分に歯医者のことを知らせて', '2026-12-24 09:20'],
  ['ja', '毎週日曜の夜七時半に祖母に電話するようリマインドして', 'sun 19:30'],
  ['ja', '今夜十時四十五分に窓を閉めるよう教えて', '2026-12-22 22:45'],
  ['ja', '金曜日にカードを送るようリマインドして', '2026-12-25 day'],
  ['tr', 'Cuma günü sabah sekiz buçukta bana pastayı hatırlat', '2026-12-25 08:30'],
  ['tr', 'Bu akşam on biri çeyrek geçe pencereyi kapatmamı hatırlat', '2026-12-22 23:15'],
  ['sv', 'Påminn mig på fredag halv nio på morgonen om tårtan', '2026-12-25 08:30'],
  ['sv', 'Påminn mig ikväll tio i elva om fönstret', '2026-12-22 22:50'],
]; // prettier-ignore

const FOURTH: Case[] = [
  ['en', 'Remind me on Wednesday week about the boiler', '2026-12-30 day|2026-12-31 day'],
  ['en', 'Could you remind me at five to midnight to open the champagne', '2026-12-22 23:55'],
  ['en', 'Remind me every Thursday at quarter to six in the evening about choir', 'thu 17:45'],
  ['de', 'Bitte Montag früh um Viertel nach sieben ans Altglas erinnern', '2026-12-28 07:15'],
  ['de', 'Denk für mich am Sonntag an die Kerzen', '2026-12-27 day'],
  ['de', 'Erinnere mich morgen Nachmittag um fünf nach halb vier an Oskar', '2026-12-23 15:35'],
  ['fr', 'Mercredi à sept heures vingt du matin, rappelle-moi les poubelles', '2026-12-23 07:20'],
  ['fr', 'Rappelle-moi samedi à midi moins cinq d’allumer le four', '2026-12-26 11:55'],
  ['fr', 'Rappelle-moi lundi de rendre les livres', '2026-12-28 day'],
  ['es', 'Recuérdame el lunes a la una y media de la tarde llamar a Nuria', '2026-12-28 13:30'],
  ['es', 'Recuérdame mañana a las diez menos veinticinco de la mañana la reunión', '2026-12-23 09:35'],
  ['es', 'Recuérdame el jueves devolver los libros', '2026-12-24 day'],
  ['it', 'Ricordami sabato alle cinque e quaranta del pomeriggio la partita', '2026-12-26 17:40'],
  ['it', 'Ricordami domani sera alle otto meno cinque di accendere il forno', '2026-12-23 19:55'],
  ['it', 'Ricordami martedì di restituire i libri', '2026-12-29 day'],
  ['pt', 'Me lembra na terça de devolver os livros', '2026-12-29 day'],
  ['pt', 'Me lembra amanhã às dez e vinte da manhã da consulta', '2026-12-23 10:20'],
  ['pt', 'Me lembra no sábado às quinze para as oito da noite do jogo', '2026-12-26 19:45'],
  ['nl', 'Herinner me maandag om tien over half negen ’s ochtends aan de glasbak', '2026-12-28 08:40'],
  ['nl', 'Herinner me morgenmiddag om half drie aan Joost', '2026-12-23 14:30'],
  ['nl', 'Herinner me woensdag aan de kaarsen', '2026-12-23 day|2026-12-30 day'],
  ['pl', 'Przypomnij mi w poniedziałek o siódmej czterdzieści rano o szkle', '2026-12-28 07:40'],
  ['pl', 'Przypomnij mi jutro po południu o wpół do trzeciej o Janku', '2026-12-23 14:30'],
  ['pl', 'Przypomnij mi we wtorek o książkach', '2026-12-29 day'],
  ['ja', '月曜日の朝七時四十分にゴミを出すようリマインドして', '2026-12-28 07:40'],
  ['ja', '明日の午後二時半に健太に電話するよう知らせて', '2026-12-23 14:30'],
  ['ja', '火曜日に本を返すようリマインドして', '2026-12-29 day'],
  ['tr', 'Yarın öğleden sonra iki buçukta Emre’yi aramamı hatırlat', '2026-12-23 14:30'],
  ['tr', 'Pazartesi günü kitapları geri vermemi hatırlat', '2026-12-28 day'],
  ['sv', 'Påminn mig imorgon eftermiddag kvart över två om Emil', '2026-12-23 14:15'],
  ['sv', 'Påminn mig på måndag att lämna tillbaka böckerna', '2026-12-28 day'],
]; // prettier-ignore

const HELD: Case[] = [
  ['en', 'Remind me at half nine tonight to hang up the washing', '2026-12-22 21:30'],
  ['en', 'On Saturday at ten to one in the afternoon remind me to leave for the match', '2026-12-26 12:50'],
  ['en', 'Remind me on Monday at eight in the morning to email the landlord', '2026-12-28 08:00'],
  ['en', 'Remind me the day after tomorrow at quarter past four in the afternoon to feed next door’s cat', '2026-12-24 16:15'],
  ['en', 'Remind me every Friday at half six in the evening to order the veg box', 'fri 18:30'],
  ['en', 'Remind me next week on Thursday to return the drill', '2026-12-31 day'],
  ['en', 'Remind me on Tuesday to post the forms', '2026-12-29 day'],
  ['de', 'Erinnere mich Donnerstag um halb zwei nachmittags an den Klempner', '2026-12-24 13:30'],
  ['de', 'Erinnere mich heute Abend um zehn vor neun an den Film', '2026-12-22 20:50'],
  ['de', 'Morgen früh um Viertel vor sieben erinnere mich an den Bus', '2026-12-23 06:45'],
  ['de', 'Erinnere mich am Dienstag um elf Uhr vormittags an die Bank', '2026-12-29 11:00'],
  ['de', 'Erinnere mich jeden Freitag um halb sechs am Abend an die Mülltonne', 'fri 17:30'],
  ['de', 'Erinnere mich Samstag an den Ölwechsel', '2026-12-26 day'],
  ['de', 'Erinnere mich übermorgen an Mias Zeugnis', '2026-12-24 day'],
  ['de', 'Erinnere mich nächste Woche am Mittwoch an die Steuer', '2026-12-30 day'],
  ['fr', 'Rappelle-moi demain à onze heures et demie du matin de goûter la soupe', '2026-12-23 11:30'],
  ['fr', 'Rappelle-moi vendredi à cinq heures moins vingt de l’après-midi d’aller à la poste', '2026-12-25 16:40'],
  ['fr', 'Ce soir à neuf heures et quart, rappelle-moi de lancer le lave-linge', '2026-12-22 21:15'],
  ['fr', 'Rappelle-moi lundi à dix heures du matin de rappeler Hugo', '2026-12-28 10:00'],
  ['fr', 'Rappelle-moi tous les mardis à sept heures et demie du soir de préparer le sac', 'tue 19:30'],
  ['fr', 'Rappelle-moi jeudi de poster la lettre', '2026-12-24 day'],
  ['fr', 'Rappelle-moi après-demain de racheter du café', '2026-12-24 day'],
  ['fr', 'Rappelle-moi mardi de la semaine prochaine d’appeler l’assurance', '2026-12-29 day'],
  ['es', 'Recuérdame el viernes a las cuatro menos diez de la tarde recoger a Leo', '2026-12-25 15:50'],
  ['es', 'Recuérdame mañana a las siete y media de la mañana bajar la basura', '2026-12-23 07:30'],
  ['es', 'Esta noche a las nueve y diez recuérdame llamar a la abuela', '2026-12-22 21:10'],
  ['es', 'Recuérdame el martes a las doce del mediodía pagar el gimnasio', '2026-12-29 12:00'],
  ['es', 'Recuérdame todos los domingos a las seis y cuarto de la tarde hacer la maleta', 'sun 18:15'],
  ['es', 'Recuérdame el lunes renovar el carné', '2026-12-28 day'],
  ['es', 'Recuérdame pasado mañana pedir la receta', '2026-12-24 day'],
  ['it', 'Ricordami venerdì alle otto e mezza di mattina di portare i documenti', '2026-12-25 08:30'],
  ['it', 'Ricordami domani alle quattro meno un quarto del pomeriggio di ritirare la giacca', '2026-12-23 15:45'],
  ['it', 'Ricordami stasera alle dieci e venti di mettere in carica la bici', '2026-12-22 22:20'],
  ['it', 'Ricordami lunedì alle undici di mattina di scrivere a Paolo', '2026-12-28 11:00'],
  ['it', 'Ricordami ogni mercoledì alle sette di sera di chiamare la nonna', 'wed 19:00'],
  ['it', 'Ricordami giovedì di annaffiare il basilico', '2026-12-24 day'],
  ['it', 'Ricordami dopodomani di spedire il pacco', '2026-12-24 day'],
  ['pt', 'Lembra-me sexta-feira às três e meia da tarde de ir ao banco', '2026-12-25 15:30'],
  ['pt', 'Me lembra amanhã às dez para as nove da manhã de ligar para a escola', '2026-12-23 08:50'],
  ['pt', 'Me lembra hoje à noite às nove e quinze de tirar a roupa', '2026-12-22 21:15'],
  ['pt', 'Lembra-me segunda-feira às onze da manhã de enviar o relatório', '2026-12-28 11:00'],
  ['pt', 'Me lembra todo domingo às sete da noite de separar o lixo', 'sun 19:00'],
  ['pt', 'Lembra-me depois de amanhã de comprar ração', '2026-12-24 day'],
  ['nl', 'Herinner me vrijdag om half twee ’s middags aan de loodgieter', '2026-12-25 13:30'],
  ['nl', 'Herinner me morgen om kwart voor acht ’s ochtends aan de trein', '2026-12-23 07:45'],
  ['nl', 'Herinner me vanavond om tien uur aan de verwarming', '2026-12-22 22:00'],
  ['nl', 'Herinner me elke zondag om vijf over zeven ’s avonds aan de planten', 'sun 19:05'],
  ['nl', 'Herinner me dinsdag aan de huur', '2026-12-29 day'],
  ['nl', 'Herinner me overmorgen aan de sleutels', '2026-12-24 day'],
  ['pl', 'Przypomnij mi w piątek o wpół do drugiej po południu o hydrauliku', '2026-12-25 13:30'],
  ['pl', 'Przypomnij mi jutro o ósmej rano o śmieciach', '2026-12-23 08:00'],
  ['pl', 'Przypomnij mi dziś wieczorem za pięć dziesiąta o praniu', '2026-12-22 21:55'],
  ['pl', 'Przypominaj mi w każdą środę o siódmej wieczorem o basenie', 'wed 19:00'],
  ['pl', 'Przypomnij mi pojutrze o kluczach', '2026-12-24 day'],
  ['pl', 'Przypomnij mi w czwartek o czynszu', '2026-12-24 day'],
  ['ja', '金曜日の午後一時半に銀行へ行くようリマインドして', '2026-12-25 13:30'],
  ['ja', '明日の朝六時五十分にバスのことを知らせて', '2026-12-23 06:50'],
  ['ja', '今夜九時に洗濯機を回すようリマインドして', '2026-12-22 21:00'],
  ['ja', '毎週水曜日の夜八時に水泳の準備を知らせて', 'wed 20:00'],
  ['ja', '木曜日に家賃を払うようリマインドして', '2026-12-24 day'],
  ['ja', '明後日に鍵を返すようリマインドして', '2026-12-24 day'],
  ['tr', 'Perşembe öğleden sonra dört buçukta bana kargoyu hatırlat', '2026-12-24 16:30'],
  ['sv', 'Påminn mig imorgon bitti klockan sju om soporna', '2026-12-23 07:00'],
]; // prettier-ignore

test('the time a reminder said in words puts on its card', async () => {
  const rp = new Replay();
  // Tuesday 22 December 2026, 19:25.
  const now = new Date(2026, 11, 22, 19, 25);
  const cases = [
    ...[...SEEN, ...SECOND, ...THIRD, ...FOURTH].map((c) => ({ c, held: false })),
    ...HELD.map((c) => ({ c, held: true })),
  ];
  const rows: { id: string; how: string; held: boolean; q: string; want: string; got: string; asked?: string; args: unknown }[] = []; // prettier-ignore
  for (const [n, { c, held }] of cases.entries()) {
    const [lang, q, want] = c;
    if (held && process.env.BENCH_NO_HELD) continue;
    const id = `${lang}-${n}`;
    const model = rp.ask(id);
    const r = await cardOf('reminder', q, now, (p, s, x) => model(p, s, x));
    const how = !r.got ? 'asked' : want.split('|').includes(r.got) ? 'right' : 'wrong';
    rows.push({ id, how, held, q, want, ...r });
  }
  const n = (held: boolean, how: string) => rows.filter((r) => r.held === held && r.how === how);
  const line = (held: boolean) =>
    `wrong ${n(held, 'wrong').length}, right ${frac(n(held, 'right').length, rows.filter((r) => r.held === held).length)}, asked ${n(held, 'asked').length}`;
  rp.finish(() => ({
    line: `remindertimes: held out ${line(true)}; seen ${line(false)}`,
    result: {
      log: rows.map((r) => `case ${r.id}${r.held ? ' held' : ''}: ${r.how} ${r.got || `- [${r.asked}]`} (want ${r.want}) ${r.q} ${r.how === 'right' ? '' : JSON.stringify(r.args)}`), // prettier-ignore
      rows,
    },
  }));
});
