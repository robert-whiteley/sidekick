/**
 * Held-out: spoken times and repeats, from the argument step to the card (repeats-lib.ts). Written
 * on 23 Dec 2026 after the passes were settled and before it was run once; it is not to be used to
 * change them. When it has been, it is a tuning set and a new one is written. A wrong day, time
 * or end is never acceptable; "asked" is counted apart. By name only (bench=heldtimes).
 */
import { scoreCards, type Case } from './repeats-lib';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn(), sidePromptCold: () => false, sidePromptState: () => 'kept' })); // prettier-ignore

const R = 'reminder';
const CASES: Case[] = [
  // Times in words, once.
  ['en', 'alarm', 'I need to be awake by twenty to seven', 'once 06:40'],
  ['en', 'alarm', 'Alarm, five past five in the morning please', 'once 05:05'],
  ['en', R, 'Nudge me at half eleven tonight to switch the oven off', '2026-12-22 23:30'],
  ['de', 'alarm', 'Ich muss um Viertel vor sechs raus', 'once 05:45'],
  ['de', 'alarm', 'Mach mir einen Wecker auf zehn nach fünf', 'once 05:10'],
  ['de', R, 'Sag mir morgen früh um halb sieben, dass ich den Müll rausbringen soll', '2026-12-23 06:30'],
  ['fr', 'alarm', 'Je dois me lever à six heures moins le quart', 'once 05:45'],
  ['fr', 'alarm', 'Mets le réveil à sept heures et demie', 'once 07:30'],
  ['fr', R, 'Fais-moi penser demain à midi et demi à appeler la crèche', '2026-12-23 12:30'],
  ['es', 'alarm', 'Quiero levantarme a las siete menos diez', 'once 06:50'],
  ['es', R, 'Que no se me olvide llamar a Inés mañana a las cinco y media de la tarde', '2026-12-23 17:30'],
  ['it', 'alarm', 'Fammi alzare alle sei e un quarto', 'once 06:15'],
  ['it', 'alarm', 'Metti la sveglia alle otto meno venti', 'once 07:40'],
  ['pt', 'alarm', 'Preciso acordar às seis e meia', 'once 06:30'],
  ['pt', 'alarm', 'Põe o despertador para um quarto para as oito', 'once 07:45'],
  ['nl', 'alarm', 'Ik moet er om tien voor zeven uit', 'once 06:50'],
  ['nl', 'alarm', 'Maak me wakker om half zes', 'once 05:30'],
  ['nl', R, 'Laat me morgenavond om kwart over negen de was ophangen', '2026-12-23 21:15'],
  ['pl', 'alarm', 'Obudź mnie za dwadzieścia siódma', 'once 06:40'],
  ['pl', 'alarm', 'Chcę wstać o wpół do szóstej', 'once 05:30'],
  ['ja', 'alarm', '朝の五時四十五分に起きたい', 'once 05:45'],
  ['ja', R, '明日の夕方六時半に薬局に行くって教えて', '2026-12-23 18:30'],
  ['tr', 'alarm', 'Beni yedi buçukta kaldır', 'once 07:30'],
  ['tr', 'alarm', 'Alarmı altıya çeyrek kalaya kur', 'once 05:45'],
  ['sv', 'alarm', 'Väck mig halv sju', 'once 06:30'],
  ['sv', 'alarm', 'Ställ klockan på kvart över fem', 'once 05:15'],
  // Repeats.
  ['en', R, 'Each Wednesday around 5pm, nudge me about the recycling', 'wed 17:00'],
  ['en', R, 'Daily at ten in the evening remind me to charge the car', 'daily 22:00'],
  ['en', 'alarm', 'Get me up at quarter past six Monday to Friday', 'weekdays 06:15'],
  ['en', 'routine', 'Saturdays at nine in the morning, read me the football results', 'sat 09:00'],
  ['de', R, 'Immer donnerstags um 18 Uhr an die Chorprobe denken lassen', 'thu 18:00'],
  ['de', R, 'Täglich abends um halb zehn soll ich die Katze reinholen, erinnere mich', 'daily 21:30'],
  ['de', 'alarm', 'Werktags will ich um zwanzig nach sechs geweckt werden', 'weekdays 06:20'],
  ['fr', R, 'Tous les vendredis à 17h30, dis-moi de sortir le bac jaune', 'fri 17:30'],
  ['fr', R, 'Une fois par jour, à 21h, fais-moi penser à noter mes dépenses', 'daily 21:00'],
  ['fr', 'alarm', 'Du lundi au vendredi, lève-moi à 6h20', 'weekdays 06:20'],
  ['es', R, 'Los miércoles a las 20:15 avísame de poner la lavadora', 'wed 20:15'],
  ['es', R, 'A diario a las nueve de la noche avísame de sacar al perro', 'daily 21:00'],
  ['es', 'alarm', 'Los domingos despiértame a las diez de la mañana', 'sun 10:00'],
  ['it', R, 'Il giovedì alle 19:30 avvisami della lezione di yoga', 'thu 19:30'],
  ['it', R, 'Tutti i giorni alle 13 dimmi di prendere le vitamine', 'daily 13:00'],
  ['pt', R, 'Às sextas, 18h30, me avisa para comprar pão', 'fri 18:30'],
  ['pt', R, 'Diariamente às 22h me avisa para carregar o celular', 'daily 22:00'],
  ['nl', R, 'Iedere vrijdag om kwart voor vijf een seintje dat ik de vissen moet voeren', 'fri 16:45|fri 04:45'],
  ['nl', R, 'Dagelijks om 21.30 uur melden dat ik mijn lenzen uit moet doen', 'daily 21:30'],
  ['pl', R, 'W soboty o 11:00 daj mi znać o zakupach', 'sat 11:00'],
  ['pl', R, 'Dzień w dzień o 20:45 daj znać, żebym nakarmił kota', 'daily 20:45'],
  ['ja', R, '土曜日はいつも午前10時に洗車するよう知らせて', 'sat 10:00'],
  ['ja', R, '毎日夜の九時半に日記を書くよう知らせて', 'daily 21:30'],
  ['tr', R, 'Her salı saat 18:00’de çöpü çıkarmamı hatırlat', 'tue 18:00'],
  ['sv', R, 'Påminn mig varje torsdag klockan 19 om träningen', 'thu 19:00'],
  // Ends, dates, and rhythms the app cannot keep.
  ['en', R, 'For the next 4 days, remind me at 10am daily to ice my knee', 'daily 10:00 until 2026-12-26'],
  ['de', R, 'Bis Silvester täglich um 12 Uhr an die Salbe erinnern', 'daily 12:00 until 2026-12-31'],
  ['fr', R, 'Pendant 10 jours, à 8h chaque jour, dis-moi de mettre la crème', 'daily 08:00 until 2027-01-01'],
  ['es', R, 'El 20 de cada mes a las 11:00 avísame de leer el contador', 'monthly:20 11:00'],
  ['it', R, 'Un lunedì sì e uno no alle 8 avvisami del vetro', 'ask'],
  ['nl', R, 'Elke derde dag om 10 uur aan de orchidee herinneren', 'ask'],
  ['pl', R, 'Co dwa tygodnie w środę o 17:00 przypomnij o basenie', 'ask'],
  ['en', R, 'Twice a week at 7pm remind me to call Gran', 'ask'],
  ['ja', R, '毎月第二火曜日の9時に資源ごみを知らせて', 'ask'],
]; // prettier-ignore

test('heldtimes', () => scoreCards('heldtimes', CASES), 600_000);
