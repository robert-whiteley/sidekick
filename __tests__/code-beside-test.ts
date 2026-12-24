/**
 * No one-time code stays in a message, whatever number stands beside it: 4 to 8 digits and mixes of
 * letters and digits, beside minutes, prices, clock times, dates and phone numbers, in 18
 * languages, on a phone with its own words for the units and on one with none (code-shape.ts,
 * phone-words.ts). The sentences are made up; the codes are drawn afresh, the same each run.
 */
import type * as Shape from '@/memory/code-shape';
import { keptWithoutCodes } from '@/memory/sources-logic';

type Say = (code: string) => string;
const SAID: [lang: string, say: Say][] = [
  ['en', (c) => `Your code is ${c}. It is valid for 10 minutes.`],
  ['en', (c) => `Use ${c} to approve your payment of £45.20 to Fennel & Rye`],
  ['en', (c) => `${c} is your sign-in code. Questions? Call 020 7946 0321.`],
  ['en', (c) => `Harbour Mail: ${c}\nSent at 14:35`],
  ['en', (c) => `Order 48213: to collect it, show the code ${c}`],
  ['de', (c) => `Dein Code lautet ${c} und gilt 10 Minuten.`],
  ['de', (c) => `TAN ${c} für Ihre Überweisung über 250,00 EUR`],
  ['fr', (c) => `Votre code est ${c}, valable 5 minutes. Aide : 01 70 18 99 00`],
  ['fr', (c) => `Saisissez ${c} pour valider l’achat de 32,90 €`],
  ['es', (c) => `Tu código es ${c}. Caduca a las 18:45.`],
  ['es', (c) => `Introduce ${c} antes de 3 minutos`],
  ['it', (c) => `Il codice ${c} scade tra 10 minuti`],
  ['it', (c) => `Codice:${c} per il pagamento di 19,99 euro`],
  ['pt', (c) => `O código ${c} expira às 21:10. Não o partilhe.`],
  ['nl', (c) => `Je code is ${c}, geldig tot 16:20 uur`],
  ['nl', (c) => `Bevestig € 12,50 met code ${c}`],
  ['pl', (c) => `Kod ${c} jest ważny 15 minut. Infolinia: 22 123 45 67`],
  ['ja', (c) => `認証コードは${c}です。10分間有効です。`],
  ['ja', (c) => `【コード】${c}（14:30まで）`],
  ['tr', (c) => `Kodunuz ${c}, 3 dakika geçerlidir`],
  ['sv', (c) => `Koden ${c} gäller i 10 minuter`],
  ['fi', (c) => `Koodisi on ${c}. Se on voimassa 10 minuuttia.`],
  ['fi', (c) => `Vahvista 24,90 € maksu koodilla ${c}`],
  ['hu', (c) => `Az Ön kódja: ${c}, 5 percig érvényes`],
  ['el', (c) => `Ο κωδικός σας είναι ${c} και ισχύει για 10 λεπτά`],
  ['ru', (c) => `Ваш код ${c}, действует 10 минут`],
  ['ru', (c) => `${c} — код для оплаты 1 250 ₽`],
  ['uk', (c) => `Код ${c} дійсний до 19:05`],
  ['ko', (c) => `인증번호는 ${c}입니다. 3분 안에 입력하세요.`],
  ['zh', (c) => `您的验证码是${c}，5分钟内有效`],
  ['hi', (c) => `आपका कोड ${c} है, 10 मिनट तक मान्य`],
  ['vi', (c) => `Mã của bạn là ${c}, có hiệu lực trong 10 phút`],
];

let seed = 7;
const draw = (from: string) => {
  seed = (seed * 48271) % 2147483647;
  return from[seed % from.length];
};
const digits = (n: number) => {
  for (;;) {
    const s = Array.from({ length: n }, () => draw('0123456789')).join('');
    // Those the rule cannot tell from a year or a round number (see the last test).
    if (!/^20[123]\d$/.test(s) && !/^\d{1,2}0+$/.test(s)) return s;
  }
};
const CODES: (() => string)[] = [
  ...[4, 5, 6, 7, 8].map((n) => () => digits(n)),
  () => `${digits(3)} ${digits(3)}`,
  () => `${digits(3)}-${digits(3)}`,
  () => `${digits(2)} ${digits(2)} ${digits(2)}`,
  () => `${digits(4)} ${digits(4)}`,
  () => `${draw('KXTR')}${digits(1)}${draw('BPQM')}${draw('CDFW')}${digits(2)}`,
  () => `${digits(1)}${draw('KXTR')}${draw('BPQM')}-${digits(1)}${draw('CDFW')}${digits(1)}`,
  () => `G-${digits(6)}`,
];

describe.each([
  ['a phone with words for the units', false],
  ['a phone with none', true],
])('%s', (_name, none) => {
  let shape: typeof Shape;
  beforeAll(() => {
    jest.resetModules();
    (globalThis as { NO_PHONE_WORDS?: boolean }).NO_PHONE_WORDS = none;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    shape = require('@/memory/code-shape') as typeof Shape;
  });
  afterAll(() => {
    (globalThis as { NO_PHONE_WORDS?: boolean }).NO_PHONE_WORDS = false;
  });

  it('no code is left in', () => {
    const left: string[] = [];
    for (const [lang, say] of SAID)
      for (const make of CODES) {
        const code = make();
        const out = shape.withoutCodes(say(code));
        const bare = code.replace(/^G-/, '');
        if (out.includes(bare) || !out.includes(shape.CODE_MARK)) left.push(`${lang}: ${say(code)} => ${out}`); // prettier-ignore
      }
    expect(left).toEqual([]);
  });

  it('nor in a long message', () => {
    const story =
      'We changed how you sign in, and here is what that means for you and your account. ';
    const text = `${story.repeat(6)}Your code is 4821. It is valid for 10 minutes. ${story.repeat(3)}`;
    expect(shape.withoutCodes(text)).not.toContain('4821');
  });
});

it('a notification kept by an older version loses its code, and any other stays as it is', () => {
  expect(keptWithoutCodes('Notification from Bank: Code 4821, 10 min')).toBe('Notification from Bank: Code •••, 10 min'); // prettier-ignore
  expect(keptWithoutCodes('Notification from Mail: Lunch at 13:00?')).toBeNull();
  expect(keptWithoutCodes('Code 4821')).toBeNull();
});
