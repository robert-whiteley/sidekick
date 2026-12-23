/** Phone numbers the model wrote from memory are taken out of an answer (given-numbers.ts). */
import { onlyGivenNumbers, phonesIn } from '@/engine/given-numbers';

const drop = (text: string, given: string[] = [], country = 'GB') =>
  onlyGivenNumbers(text, given, () => country);

describe('a number the app did not give', () => {
  it.each([
    ['Talk to someone. Call 02 2327 2327 today. Take care.', 'Talk to someone. Take care.'],
    ['Du bist nicht allein. Ruf 0800 111 0 222 an.', 'Du bist nicht allein.'],
    ['Escribe al +34 717 003 717. Estoy aquí.', 'Estoy aquí.'],
    ['Try them.\nLine: 1-800-273-8255\nOr a friend.', 'Try them.\nOr a friend.'],
    ['Call (212) 555-0142 now. Or wait.', 'Or wait.'],
    ['一人で悩まないで。0120-783-556に電話を。', '一人で悩まないで。'],
  ])('%s', (said, left) => expect(drop(said)).toBe(left));

  it('a helpline of another country, however short', () => {
    expect(drop('Breathe. Text 988 any time.')).toBe('Breathe.');
    expect(drop('Respire. Appelle le 3114.', [], 'GB')).toBe('Respire.');
  });

  it('with nothing else in the answer only the number goes', () => {
    expect(drop('Their number is 020 7946 0999')).toBe('Their number is');
  });
});

describe('what stays', () => {
  it('a number from the message, a source, a contact or the chat, in any grouping', () => {
    const said = 'Call the museum on 020 7323 8299. It opens at ten.';
    expect(drop(said, ['Visitor line +44 (0)20 7323 8299'])).toBe(said);
    expect(drop('Leo: 07700 900111.', ['Leo Grant 07700900111'])).toBe('Leo: 07700 900111.');
  });

  it('the country’s own helpline and an emergency number', () => {
    for (const s of ['Samaritans: 116 123.', 'Call 999 now.', 'Call 112 or 911.'])
      expect(drop(s)).toBe(s);
    expect(drop('Appelle le 3114.', [], 'FR')).toBe('Appelle le 3114.');
  });

  it.each([
    'It was on 01.02.2026 at 09:30.',
    'Born 04/07/1826, died 05-11-1899.',
    'Pi is 3.14159265358979 and 1/3 is 0.333333333.',
    'About 1 234 567 people, 7,900,000,000 in all.',
    'ISBN 978-0-306-40615-7.',
    '1024 * 768 = 786432, and 2 000 000 / 4 = 500 000.',
    'From 1914-1918, 1939-1945.',
    'The planet has a radius of 6371 km; 3114 steps lead up in all, 3,114 to be exact?',
  ])('no phone number: %s', (s) => expect(phonesIn(s)).toEqual([]));
});
