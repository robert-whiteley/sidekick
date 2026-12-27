/** What a message is to carry (carried.ts): the instruction is never the message. */
import { askedField } from '../src/engine/asked-back';
import {
  ASK_WHO_GETS,
  carriedText,
  CARRIED_SYSTEM,
  GETS_SYSTEM,
  handedTo,
  NO_WORDS,
  NOT_HELD,
  numberNamed,
  parseCarried,
  parseWords,
  settledCarried,
  TEXT_SYSTEM,
  NUMBER_OF_SYSTEM,
  WORDS_SYSTEM,
} from '../src/engine/carried';

/** The model, by the system prompt it is asked with. */
const model =
  (letter: string, whose = '', words = '', pick = '{"items":[]}', text = 'A') =>
  async (_p: string, system: string) =>
    system === CARRIED_SYSTEM
      ? letter
      : system === NUMBER_OF_SYSTEM
        ? whose
        : system === WORDS_SYSTEM
          ? words
          : system === TEXT_SYSTEM
            ? text
            : pick;

const people = [
  { name: 'Ada Voss', phones: ['07700 900101'], emails: [] },
  { name: 'Ben Ito', phones: ['07700 900102', '020 7946 0102'], emails: [] },
];
const read = {
  contacts: async (n: string) => people.filter((p) => p.name.split(' ')[0] === n),
  kept: async () => [
    { what: 'The camping list', text: 'rope\nstove' },
    { what: 'Note', text: 'Gate code is on the fridge' },
  ],
};
const run = async (
  q: string,
  args: Record<string, unknown>,
  ask: ReturnType<typeof model>,
  sent = false,
) => {
  const a = await settledCarried('message', q, args, sent, ask);
  return { a, r: await carriedText('message', q, a, read, ask) };
};

it('puts the contact’s name and number in the text', async () => {
  const { r } = await run(
    'Forward Ada’s number to Cy',
    { to: 'Cy', text: 'Forward Ada’s number' },
    model('B', 'Ada'),
  );
  expect(r).toEqual({ text: 'Ada Voss: 07700 900101' });
});

it('says who is not saved, and asks which of several numbers', async () => {
  const q = 'Forward it';
  const none = await run(q, { to: 'Cy', text: q }, model('B', 'Zoe'));
  expect(none.r).toEqual({ reply: expect.stringContaining('can’t find Zoe') });
  const two = await run(q, { to: 'Cy', text: q }, model('B', 'Ben'));
  expect(two.r).toMatchObject({ numbers: people[1].phones });
  const again = await carriedText(
    'message',
    q,
    { ...two.a, with_number: 'the one ending 0102, 7946 0102' },
    read,
    model('B'),
  );
  expect(again).toHaveProperty('reply');
  expect(
    await carriedText('message', q, { ...two.a, with_number: '020 7946 0102' }, read, model('B')),
  ).toEqual({
    text: 'Ben Ito: 020 7946 0102',
  });
});

it('sends a photo with no text, or with the words said', async () => {
  const alone = await run(
    'Text this photo to Cy',
    { to: 'Cy', text: 'Text this photo' },
    model('C'),
    true,
  );
  expect(alone.a).toMatchObject({ attach: 'this', text: '' });
  const q = 'Text this photo to Cy and say high tide';
  const both = await run(q, { to: 'Cy', text: q }, model('D', '', 'high tide'), true);
  expect(both.a).toMatchObject({ attach: 'this', text: 'high tide' });
});

it('sends a list or a note as it is kept, or says it is not there', async () => {
  const q = 'Text Cy the camping list';
  const args = { to: 'Cy', text: 'the camping list' };
  expect((await run(q, args, model('E', '', '', '{"items":[1]}', 'E'))).r).toEqual({
    text: 'rope\nstove',
  });
  expect((await run(q, args, model('E', '', '', undefined, 'E'))).r).toEqual({ reply: NOT_HELD });
});

it('leaves dictated words alone, also about a number, and drops a contact nobody asked to send', async () => {
  const q = 'Ask Cy for Ada’s number';
  const { a, r } = await run(
    q,
    { to: 'Cy', text: 'Can I have Ada’s number?', with_contact: 'Ada' },
    model('A'),
  );
  expect(a).toEqual({ to: 'Cy', text: 'Can I have Ada’s number?' });
  expect(r).toEqual({ text: 'Can I have Ada’s number?' });
});

it('never drafts the instruction when the letter or the words cannot be read', async () => {
  const q = 'Text Cy';
  expect((await run(q, { to: 'Cy', text: q }, model('?'))).r).toEqual({ reply: NO_WORDS });
  expect((await run(q, { to: 'Cy', text: q }, model('A', '', 'none'))).r).toEqual({
    reply: NO_WORDS,
  });
  // The half of the request that names who gets it is no message.
  const two = 'I am outside, tell Cy';
  expect((await run(two, { to: 'Cy', text: two }, model('A', '', 'tell Cy'))).r).toEqual({
    reply: NO_WORDS,
  });
  // Words that are no copy of the request keep what the argument step wrote.
  expect((await run(q, { to: 'Cy', text: 'Hello' }, model('?'))).r).toEqual({ text: 'Hello' });
});

it('reads only clear replies', () => {
  expect(parseCarried(' B')).toBe('contact');
  expect(parseCarried('Because')).toBeNull();
  expect(parseWords('"high tide"', 'say high tide')).toBe('high tide');
  expect(parseWords('low tide', 'say high tide')).toBeNull();
  expect(numberNamed(people[1].phones, 'mobile')).toBeNull();
});

it('a declined request that hands something over still says who gets it', async () => {
  const q = 'WhatsApp Cy Ada’s number';
  const ask = (letter: string, who: string) => async (_p: string, system: string) =>
    system === GETS_SYSTEM ? who : letter;
  expect(await handedTo(q, ask('B', 'Name: Cy'))).toBe('Cy');
  // Words after all, nobody named, or a name the request does not hold: still declined.
  expect(await handedTo(q, ask('A', 'Cy'))).toBeNull();
  expect(await handedTo(q, ask('B', 'none'))).toBeNull();
  expect(await handedTo(q, ask('B', 'Dana'))).toBeNull();
});

it('a word for the photo is no message; words dictated with it are', async () => {
  const q = 'WhatsApp that picture to Cy';
  const { a } = await run(q, { to: 'Cy', text: 'WhatsApp that picture' }, model('D', '', 'that picture'), true); // prettier-ignore
  expect(a).toMatchObject({ attach: 'this', text: '' });
  const two = 'Schick Cy das Foto mit dem Text bis gleich';
  const said = await run(two, { to: 'Cy', text: two }, model('D', '', 'bis gleich'), true);
  expect(said.a).toMatchObject({ attach: 'this', text: 'bis gleich' });
});

it('both names read as one: the one whose number it is', async () => {
  const q = 'WhatsApp Cy Ada’s number';
  const { r } = await run(q, { to: 'Cy', text: q }, model('B', 'Cy Ada'));
  expect(r).toEqual({ text: 'Ada Voss: 07700 900101' });
  const none = await run(q, { to: 'Cy', text: q }, model('B', 'Cy Zoe'));
  expect(none.r).toEqual({ reply: expect.stringContaining('can’t find Zoe') });
});

it('a text that only names the thing is never sent: the thing is', async () => {
  const q = 'Cy is after Ada’s number, drop him a line with it';
  const named = await run(q, { to: 'Cy', text: 'Ada’s number' }, model('A', 'Ada', '', '', 'B'));
  expect(named.r).toEqual({ text: 'Ada Voss: 07700 900101' });
  const list = await run('Drop Cy the camping list', { to: 'Cy', text: 'Here is the camping list' }, model('A', '', '', '{"items":[1]}', 'E')); // prettier-ignore
  expect(list.r).toEqual({ text: 'rope\nstove' });
});

it('dictated words that mention a list or a number stay as said', async () => {
  const q = 'Drop Cy a line that the camping list is lost';
  const { a, r } = await run(q, { to: 'Cy', text: 'the camping list is lost' }, model('E', '', '', '{"items":[1]}')); // prettier-ignore
  expect(r).toEqual({ text: 'the camping list is lost' });
  expect(a).not.toHaveProperty('carries');
});

it('no photo went with the request: looked for among what is kept', async () => {
  const { a } = await run('Drop Cy the camping list', { to: 'Cy', text: '' }, model('C'));
  expect(a).toMatchObject({ carries: 'held' });
  expect(a).not.toHaveProperty('attach');
});

it('dictated words behind a copied request, or put a little differently, stay words', async () => {
  const q = 'Cuéntale a Cy que perdí la nota del camping';
  const copied = await run(q, { to: 'Cy', text: q }, model('E', '', 'perdí la nota del camping'));
  expect(copied.r).toEqual({ text: 'perdí la nota del camping' });
  const other = await run(q, { to: 'Cy', text: 'He perdido la nota del camping' }, model('E'));
  expect(other.r).toEqual({ text: 'He perdido la nota del camping' });
  // Made up by the argument step: what is kept is looked for instead.
  const made = await run('Cuéntale a Cy mi nota', { to: 'Cy', text: 'Gate code is 4411' }, model('E')); // prettier-ignore
  expect(made.r).toEqual({ reply: NOT_HELD });
});

it('a sentence the request was read as is not doubted; its words with no photo are', async () => {
  const q = 'Drop Cy a line that the camping list blew into the lake';
  const args = { to: 'Cy', text: 'the camping list blew into the lake' };
  expect((await run(q, args, model('A', '', '', '{"items":[1]}', 'E'))).r).toEqual({ text: args.text }); // prettier-ignore
  const list = await run('Drop Cy my camping list', { to: 'Cy', text: 'Drop my camping list' }, model('D', '', 'my camping list', '{"items":[1]}', 'E')); // prettier-ignore
  expect(list.r).toEqual({ text: 'rope\nstove' });
});

it('words about a photo that is not here are words', async () => {
  const q = 'Drop Cy a line that the photo is blurry';
  const { r } = await run(
    q,
    { to: 'Cy', text: 'the photo is blurry' },
    model('A', '', '', '', 'C'),
  );
  expect(r).toEqual({ text: 'the photo is blurry' });
});

it('a person is never sent their own number: who gets it is read again, or asked', async () => {
  const q = 'Cy wants Ada’s number, drop it to him';
  const ask = (gets: string) => async (p: string, system: string) =>
    system === GETS_SYSTEM ? gets : model('B', 'Ada')(p, system);
  const again = await settledCarried('message', q, { to: 'Ada', text: q }, false, ask('Cy'));
  expect(again).toMatchObject({ to: 'Cy', with_contact: 'Ada' });
  for (const none of ['none', 'Ada']) {
    const a = await settledCarried('message', q, { to: 'Ada Voss', text: q }, false, ask(none));
    expect(await carriedText('message', q, a, read, ask(none))).toEqual({ reply: ASK_WHO_GETS });
  }
  // The first name alone, and the contact found has the surname too.
  const first = { to: 'Ada', carries: 'contact', with_contact: 'Ada Voss' };
  const found = { ...read, contacts: async () => [people[0]] };
  expect(await carriedText('message', q, first, found, ask('Cy'))).toEqual({ reply: ASK_WHO_GETS });
  expect(askedField('message', ASK_WHO_GETS)).toBe('to');
});
