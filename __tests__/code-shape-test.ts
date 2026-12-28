/**
 * One-time codes hidden by shape in any language (src/memory/code-shape.ts), and how often an
 * English notification with no code loses a number to the rule. The texts are made up for this
 * test; none is in a prompt.
 */
import { screenForMemory } from '@/engine/screen-service-logic';
import { CODE_MARK, codeGroups, plainDigits, withoutCode } from '@/memory/code-shape';
import { notificationText } from '@/memory/sources-logic';

/** Notifications that carry a one-time code, with the code. */
const CODES: [lang: string, text: string, code: string][] = [
  ['de', 'Ihr Bestätigungscode lautet 482913. Er ist 10 Minuten gültig.', '482913'],
  ['de', 'Sparkasse: Ihre TAN für die Anmeldung ist 73920184', '73920184'],
  ['de', '915 204 ist Ihr Anmeldecode für Postfach', '915 204'],
  ['fr', 'Votre code de connexion est 305718. Ne le partagez avec personne.', '305718'],
  ['fr', 'Banque Lumière : saisissez 6641 pour valider votre paiement', '6641'],
  ['es', 'Tu clave de acceso es 771204. Caduca en 5 minutos.', '771204'],
  ['es', 'Introduce 2847 para confirmar tu número', '2847'],
  ['it', 'Il tuo codice di verifica è 590336', '590336'],
  ['it', 'Usa 118-942 per accedere al tuo account', '118-942'],
  ['pt', 'O seu código de segurança é 446821. Válido por 3 minutos.', '446821'],
  ['nl', 'Je inlogcode is 203957. Deel deze met niemand.', '203957'],
  ['nl', 'Gebruik 8830 om je betaling te bevestigen', '8830'],
  ['pl', 'Twój kod logowania to 615093. Nikomu go nie podawaj.', '615093'],
  ['pl', 'Hasło jednorazowe: 38271946', '38271946'],
  ['ja', '認証番号は740218です。10分間有効です。', '740218'],
  ['ja', 'ログイン用の番号：５９３１０６', '５９３１０６'],
  ['ja', '確認のため 4471 を入力してください', '4471'],
  ['sv', 'Din engångskod är 660152', '660152'],
  ['tr', 'Giriş şifreniz 908417, kimseyle paylaşmayın', '908417'],
  ['ar', 'رمز التحقق الخاص بك هو ٤٨٢٠١٣', '٤٨٢٠١٣'],
  ['en', 'Use 551 209 to finish signing in to Harbour Mail', '551 209'],
  ['en', '@harbourmail.example #390174', '390174'],
];

/** English notifications with no code in them: a number hidden here is a number lost. */
const PLAIN: string[] = [
  'Your parcel arrives today between 14:00 and 16:00',
  'Dana: are we still on for 7 tonight?',
  'You walked 8,412 steps yesterday, 12% more than Monday',
  'Rent of £1,250.00 leaves your account on 1 January',
  'Flight LX318 to Zurich boards at gate B42 at 18:25',
  'Meeting moved to 22/12/2026 at 3pm, room 4',
  'Call back on 020 7946 0321 when you can',
  'Missed call from +44 7700 900123',
  'Your order #4821973 has shipped',
  'Order 30518 is ready to collect at the front desk',
  'Card ending 4417 was used for $23.80 at Fennel & Rye',
  'Payment of 4500 EUR received from Okafor Ltd',
  'You have 3 new messages and 12 unread emails',
  'Sale ends 31 December 2026: 20% off everything',
  'Battery at 15%, plug in soon',
  'Tom: the door code at the gym changed again, ask at reception',
  'Storage almost full: 2048 MB left',
  'Your 2026 tax summary is ready to download',
  'Marek shared an album: Lisbon 2025 (48 photos)',
  'Reminder: dentist tomorrow at 09:30',
  'Train 1742 to Leeds is delayed by 25 minutes',
  'Electricity reading due: last reading was 48213 kWh',
  'Level 37 complete! You earned 1500 coins',
  'Invoice 20261187 from Brightwater is due in 14 days',
  'Priya: my new flat is number 1204, buzz when you arrive',
  'Your booking reference is KX7P2Q',
  'Tracking: 1Z 999 AA1 01 2345 6784 is out for delivery',
  'Temperature dropped to 3°C, frost expected after 22:00',
  'Refund of €19.99 issued to your card',
  'Podcast: episode 212 of The Long Table is out',
  'Gym: you have been 16 times this month',
  'Sam: can you bring 2 chairs and the 5000 lumen lamp?',
  'Software update 14.2.1 is ready to install',
  'Bus 73 leaves in 4 minutes from stop K',
  'Your table for 6 is confirmed for Friday at 7:30pm',
  'Water bill: 10432 litres used since October',
  'Heads up: road closed on the A4174 until 5 January',
  'Lena: the wifi name is Birchwood, password is on the fridge',
  'You ran 5.2 km in 28:14, a new best',
  'Ticket 558201 was closed by support',
  'Nadia sent you 1200 points',
  'The 10000 steps goal was reached at 17:42',
];

const hidden = (text: string) => withoutCode(text) !== text;

test('a code is left out of a notification in any language, the rest kept', () => {
  const kept = CODES.filter(([, text]) => !hidden(text));
  // Every one of these is hidden: a code kept is the failure this rule is for.
  expect(kept.map(([l, t]) => `${l}: ${t}`)).toEqual([]);
  for (const [, text, code] of CODES) {
    const out = withoutCode(text);
    expect(out).toContain(CODE_MARK);
    expect(out).not.toContain(code);
    expect(out.length).toBeGreaterThan(CODE_MARK.length);
  }
});

test('English notifications with no code: how many lose a number', () => {
  const lost = PLAIN.filter(hidden);
  console.log(
    `code-shape: codes hidden ${CODES.filter(([, t]) => hidden(t)).length}/${CODES.length}; ` +
      `English notifications with no code that lose a number ${lost.length}/${PLAIN.length}: ${JSON.stringify(lost)}`,
  );
  // Bare numbers of four to eight digits, and a booking's letters and digits, are the ones it
  // cannot tell from a code: both may be one, so both go.
  expect(lost.length).toBeLessThanOrEqual(8);
  // What is hidden is the number alone: the rest of the text stays.
  for (const text of lost) expect(withoutCode(text).length).toBeGreaterThan(text.length - 9);
});

test('what a number stands beside says it is no code', () => {
  for (const text of [
    'Total 4500 EUR',
    '€ 4500 paid',
    '5000円のお支払いがありました',
    '2026年の予定',
    'Call 0170 1234567',
    'Due 22.12.2026',
    'Ends at 1430 hours',
    'Model A1234 is back in stock',
    'Order #482913 shipped',
    'Pay 1200 złotych by Friday',
    '8532 Minuten gehört',
  ])
    expect([text, codeGroups(text)]).toEqual([text, []]);
  // Two groups: which is the code cannot be told, so neither stays.
  expect(withoutCode('Order 48213, your code is 739204')).not.toMatch(/48213|739204/);
  // A long text is no code message.
  const long = `${'word '.repeat(80)}482913`;
  expect(withoutCode(long)).toBe(long);
});

test('digits of any script are read as digits, one for one', () => {
  expect(plainDigits('５９３１０６')).toBe('593106');
  expect(plainDigits('٤٨٢٠١٣')).toBe('482013');
  expect(plainDigits('abc ۱۲۳')).toBe('abc 123');
});

test('the notification text kept in memory has no code', () => {
  const e = { at: 0, pkg: 'x.sms', app: 'Messages', title: 'Postfach', text: CODES[0][1] };
  const kept = notificationText(e);
  expect(kept).toContain('Postfach');
  expect(kept).not.toContain('482913');
  // The English words still drop the notification whole.
  expect(notificationText({ ...e, text: 'Your verification code is 482913' })).toBeNull();
});

test('a screen line that is a code loses it; other numbers on a screen stay', () => {
  const screen = ['Anmeldung', 'Ihr Code: 482913', 'Schritte heute 8532', 'Bestellung 30518', '123 456'].join('\n'); // prettier-ignore
  const kept = screenForMemory(screen);
  expect(kept).not.toContain('482913');
  expect(kept).not.toContain('123 456');
  expect(kept).toContain('8532');
  expect(kept).toContain('30518');
});

describe('a four-digit code beside how long it is good for', () => {
  // On the phone the engine has no word for a minute: the 10 was a number of the message's own,
  // and the code was kept (23 Dec 2026). The words now come from the phone (phone-words.ts).
  it.each([
    'Your code is 4821. It is valid for 10 minutes.',
    'Dein Code lautet 4821 und gilt 10 Minuten.',
    'Votre code est 4821, valable 10 minutes.',
    'Tu código es 4821. Caduca en 10 minutos.',
    '認証コードは4821です。10分間有効です。',
  ])('%s', (text) => {
    expect(withoutCode(text)).not.toContain('4821');
  });
});
