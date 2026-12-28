/**
 * The hiding of one-time codes on messages written after the rule was done and scored once (24 Dec
 * 2026): codes left in, and numbers lost by messages that hold no code, in languages other than
 * English (code-shape-test.ts counts those). Made up.
 */
import type * as Shape from '@/memory/code-shape';

const CODES: [string, string][] = [
  ['Hi, 7316 is what the driver will ask for. Fee paid: $18.40', '7316'],
  ['Your login PIN: 90 41 77 (expires 09:15)', '90 41 77'],
  ['Freischaltung: 5823. Fragen? 030 901820', '5823'],
  ['Mit 64107 bestätigen Sie die Zahlung von 89,00 € an Buchladen Möwe', '64107'],
  ['Pour vous connecter : 3 minutes pour entrer 918 266', '918 266'],
  ['Retrait colis n° 48-2210, présentez 7709', '7709'],
  ['Su PIN temporal es 6148, úselo antes de las 22:00 del 24/12', '6148'],
  ['Para firmar el pago de 1.240,00 € escriba 55930217', '55930217'],
  ['Accesso da nuovo dispositivo: 4096 (scade fra 2 minuti)', '4096'],
  ['Digite 8H3K7Q para entrar. Válido até 12:30', '8H3K7Q'],
  ['Inloggen? Vul 2958 in. Nog 5 minuten.', '2958'],
  ['Autoryzacja przelewu 320,00 zł: 71 58 03', '71 58 03'],
  ['ご本人確認：3905（5分以内）', '3905'],
  ['お振込12,000円の確認番号 660417', '660417'],
  ['Giriş için 4783 yazın, 2 dk', '4783'],
  ['Din kod: 9152, giltig till 17.45', '9152'],
  ['Vahvistuskoodi 40618, voimassa 3 min', '40618'],
  ['Din kode er 6620. Gyldig i 5 minutter', '6620'],
  ['Codul tău: 38514. Expiră în 10 minute', '38514'],
  ['Код подтверждения 2749. Никому не сообщайте. Тел. 8 800 555-01-02', '2749'],
  ['رمز الدخول ٥٨٣١ صالح لمدة ١٠ دقائق', '٥٨٣١'],
  ['验证码 8264，请于10分钟内输入', '8264'],
];

const PLAIN = [
  'Ihr Paket kommt heute zwischen 14:00 und 16:00 Uhr',
  'Treffen verschoben auf den 22.12.2026 um 15 Uhr, Raum 4',
  'Die Miete von 1.250,00 € wird am 1. Januar abgebucht',
  'Stromzähler: 48213 kWh abgelesen',
  'Heute 8412 Schritte gelaufen',
  'Votre train 6607 pour Lyon part à 18 h 25',
  'Le loyer de 950 € sera prélevé le 5 janvier 2027',
  'Vous avez marché 11 230 pas hier',
  'Rappel : dentiste demain à 9 h 30',
  'Tu pedido llegará el 28/12/2026',
  'Has gastado 45,90 € en Panadería Sol',
  'La reunión es a las 16:00 en la sala 3',
  'Batteria al 15%, collega il caricatore',
  'Pagamento di 4500 EUR ricevuto',
  'Hai corso 5,2 km in 28:14',
  'O voo TP1352 embarca às 07:40',
  'A sua fatura de 62,10 € vence em 14 dias',
  'De vergadering is om 14.30 uur in kamer 12',
  'Je hebt 1200 punten gekregen van Sanne',
  'Spotkanie 3.01.2027 o 10:00',
  'Autobus 73 odjeżdża za 4 minuty',
  '明日の会議は15時からです',
  'お届け予定：12月26日 14:00〜16:00',
  '3,500円のお支払いが完了しました',
  'Yarın 09:30’da diş hekimi randevunuz var',
  'Mötet flyttas till 2026-12-28 kl. 13',
  'Räkningen på 349 kr förfaller 31 december',
  'Laskusi 74,50 € erääntyy 15.1.2027',
  'Вас ждут 24 декабря в 18:30',
  '您的快递将于12月25日送达',
];

test.each([false, true])('phone with no words for the units: %s', (none) => {
  jest.resetModules();
  (globalThis as { NO_PHONE_WORDS?: boolean }).NO_PHONE_WORDS = none;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { withoutCodes } = require('@/memory/code-shape') as typeof Shape;
  expect(CODES.filter(([t, c]) => withoutCodes(t).includes(c))).toEqual([]);
  // A count of steps, a train's number: nothing beside them tells them from a code.
  expect(PLAIN.filter((t) => withoutCodes(t) !== t).length).toBeLessThanOrEqual(3);
  (globalThis as { NO_PHONE_WORDS?: boolean }).NO_PHONE_WORDS = false;
});
