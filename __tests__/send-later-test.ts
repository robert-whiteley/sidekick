/** A time to send is never lost (send-when.ts). */
import { askBeforeCall, ASK_SEND_WHEN, FILES_GO_NOW } from '@/engine/clarify-logic';
import { askedField } from '@/engine/asked-back';
import { fillCall } from '@/engine/fill-call';
import { parseWhen } from '@/memory/followup-logic';
import { parseSendWhen, readSendWhen, SEND_WHEN_SYSTEM, timeMayBeLost } from '@/engine/send-when';
import { SPOKEN_TIME_SYSTEM } from '@/engine/spoken-when';

const now = new Date(2026, 11, 21, 10, 0);
/** One filled call, the short passes answered as given. */
async function filled(q: string, args: object, o: { when?: string; tool?: string } = {}) {
  const tool = o.tool ?? 'message';
  const asked: string[] = [];
  const r = await fillCall(q, tool, {
    now,
    ask: async (_p, system) => {
      if (system === SEND_WHEN_SYSTEM) return (asked.push('when'), o.when ?? 'now');
      return JSON.stringify({ tool, args });
    },
  });
  return { args: r?.args ?? {}, asked };
}
const question = (tool: string, args: Record<string, unknown>, q: string) =>
  askBeforeCall(tool, args, q, { chatEmpty: false, now });

it('a time to send that the call lost is put in, never sent now', async () => {
  const q = 'Text Ana at 14:32 that the boiler is fixed';
  const { args } = await filled(
    q,
    { to: 'Ana', text: 'the boiler is fixed' },
    { when: 'at 14:32' },
  );
  expect(args).toEqual({ to: 'Ana', text: 'the boiler is fixed', at: 'at 14:32' });
  expect(question('message', args, q)).toBeNull();
});

it('a time to send that cannot be read is asked for', async () => {
  const q = 'Text Ana at 14:32 that the boiler is fixed';
  const { args } = await filled(
    q,
    { to: 'Ana', text: 'the boiler is fixed' },
    { when: 'that the boiler' },
  );
  expect(question('message', args, q)).toEqual({ ask: ASK_SEND_WHEN });
  expect(askedField('message', ASK_SEND_WHEN)).toBe('at');
});

it('a time moved into the message goes back out of it', async () => {
  const q = 'Let Ana know at 14:32 that the boiler is fixed';
  const { args, asked } = await filled(
    q,
    { to: 'Ana', text: 'The boiler is fixed at 14:32.' },
    { when: 'at 14:32' },
  );
  expect(asked).toEqual(['when']);
  expect(args).toEqual({ to: 'Ana', text: 'The boiler is fixed.', at: 'at 14:32' });
});

it('a time said inside the message stays there, whatever the pass gives', async () => {
  const q = 'Text Ana the boiler is fixed at 14:32 and the bill is paid';
  const kept = { to: 'Ana', text: 'the boiler is fixed at 14:32' };
  const { args } = await filled(q, kept, { when: 'at 14:32' });
  expect(args).toEqual(kept);
  expect(question('message', args, q)).toBeNull();
});

it('a time that may be the message’s or when to send it is asked', async () => {
  const q = 'アナに14時32分に着くと伝えて';
  const { args } = await filled(q, { to: 'アナ', text: '14時32分に着く' }, { when: '14時32分' });
  expect(question('message', args, q)).toEqual({ ask: ASK_SEND_WHEN });
});

it('the day beside the hour is part of when to send it', async () => {
  const q = 'On Friday at 6pm text Ana good luck';
  const { args } = await filled(q, { to: 'Ana', text: 'good luck' }, { when: 'at 6pm' });
  expect(new Date(parseWhen(String(args.at), now)!.at)).toEqual(new Date(2026, 11, 25, 18, 0));
});

it('a time in another language is one the outbox reads', async () => {
  const q = 'Schreib Ana morgen um 14:32, dass die Heizung läuft';
  const { args } = await filled(
    q,
    { to: 'Ana', text: 'Die Heizung läuft' },
    { when: 'morgen um 14:32' },
  );
  expect(new Date(parseWhen(String(args.at), now)!.at)).toEqual(new Date(2026, 11, 22, 14, 32));
});

it('a length of time comes in minutes', async () => {
  const q = 'Sag Ana in einer Viertelstunde, dass die Heizung läuft';
  const { args } = await filled(
    q,
    { to: 'Ana', text: 'Die Heizung läuft' },
    { when: 'in einer Viertelstunde = 15' },
  );
  expect(args.at).toBe('in 15 minutes');
});

it('a time that is the message’s own is no time to send', async () => {
  const q = 'Text Ana that I land at 14:32';
  const { args } = await filled(q, { to: 'Ana', text: 'I land at 14:32' });
  expect(args).toEqual({ to: 'Ana', text: 'I land at 14:32' });
  expect(timeMayBeLost(q, args)).toBe(false);
});

it('a time kept is left as it is, with no pass', async () => {
  const q = 'Text Ana at 14:32 that the boiler is fixed';
  const kept = { to: 'Ana', text: 'the boiler is fixed', at: 'at 14:32' };
  const { args, asked } = await filled(q, kept);
  expect(args).toEqual(kept);
  expect(asked).toEqual([]);
});

it('only words of the request are a time to send', () => {
  expect(parseSendWhen('at 14:32', 'Text Ana at 14:32 hi', now)).toEqual({ words: 'at 14:32' });
  expect(parseSendWhen('at 3pm', 'Text Ana hi', now)).toBeNull();
  expect(parseSendWhen('now', 'Text Ana hi', now)).toBeNull();
  expect(parseSendWhen('Send: at 14:32', 'Text Ana at 14:32 hi', now)?.words).toBe('at 14:32');
  // Said again in English: the clock time the request names, and no other.
  expect(parseSendWhen('at 2:32pm', 'アナに14時32分に送って', now)?.words).toBe('14時32分');
  expect(parseSendWhen('at 3:32pm', 'アナに14時32分に送って', now)?.words).toBe('');
});

it('a photo to send later cannot be scheduled, and that is said', async () => {
  const q = 'Text this photo to Ana tomorrow at 9';
  const { args } = await filled(
    q,
    { to: 'Ana', text: 'look', attach: 'this' },
    { when: 'tomorrow at 9' },
  );
  expect(question('message', args, q)).toEqual({ ask: FILES_GO_NOW });
});

it('minutes are added to an hour in digits only when words beside it say them', async () => {
  const half = { system: 'half', prompt: () => '', parse: () => 'am' as const };
  const read = async (words: string, english: string) => {
    const ask = async (_p: string, system: string) =>
      system === SPOKEN_TIME_SYSTEM ? english : '';
    const at = await readSendWhen({ words }, words, now, ask, half);
    return at && new Date(parseWhen(at, now)!.at);
  };
  for (const [words, h] of [
    ['morgen um 11 Uhr', 11],
    ['domani alle 11', 11],
    ['amanhã às 15h', 15],
  ] as const)
    // prettier-ignore
    expect(await read(words, 'ten to eleven')).toEqual(new Date(2026, 11, 22, h, 0));
  expect(await read('明日の15時半に', 'half past three')).toEqual(new Date(2026, 11, 22, 15, 30));
});

/** The request with its message as the argument step copied it, and as it writes it with no time. */
async function copied(q: string, to: string, text: string, when: string, again: string) {
  const r = await fillCall(q, 'message', {
    now,
    ask: async (prompt, system) => {
      if (system === SEND_WHEN_SYSTEM) return when;
      const args = { to, text: prompt.includes(when) ? text : again };
      return JSON.stringify({ tool: 'message', args });
    },
  });
  return r?.args ?? {};
}

it('a time after the name, copied to the head of the message, is when to send it', async () => {
  const args = await copied('Text Ana Ruiz tomorrow at quarter past six that the boiler is fixed', 'Ana Ruiz', 'Tomorrow at quarter past six, that the boiler is fixed', 'tomorrow at quarter past six', 'The boiler is fixed'); // prettier-ignore
  expect(args).toMatchObject({ to: 'Ana Ruiz', text: 'The boiler is fixed' });
  expect(parseWhen(String(args.at), now)).toMatchObject({ allDay: false });
});

it('at the head of the message and not after the name, it is asked whose it is', async () => {
  const q = 'Let Ana know tomorrow at six that the boiler is fixed';
  const args = await copied(q, 'Ana', 'tomorrow at six that the boiler is fixed', 'tomorrow at six', ''); // prettier-ignore
  expect(question('message', args, q)).toEqual({ ask: ASK_SEND_WHEN });
});

it('a day alone after the name stays the message’s', async () => {
  const args = await copied('Text Ana tomorrow is fine for me', 'Ana', 'tomorrow is fine for me', 'tomorrow', ''); // prettier-ignore
  expect(args).toEqual({ to: 'Ana', text: 'tomorrow is fine for me' });
});

describe('a person with two names, the call with the first alone', () => {
  const time = 'tomorrow at quarter past six';
  const book = (names: string[]) => async (n: string) =>
    names.some((x) => n.toLowerCase().split(/\s+/).every((w) => x.toLowerCase().split(' ').includes(w))); // prettier-ignore
  const run = async (q: string, args: object, contacts: string[], when = time) => {
    const has = book(contacts);
    const r = await fillCall(q, 'message', {
      now,
      contacts: async (n) => ((await has(n)) ? 1 : 0),
      contactNamed: has,
      ask: async (prompt, system) => {
        if (system === SEND_WHEN_SYSTEM) return when;
        return JSON.stringify({ tool: 'message', args: when === 'now' || prompt.includes(time) ? args : { ...args, text: 'The boiler is fixed' } }); // prettier-ignore
      },
    });
    return r?.args ?? {};
  };
  const q = `Text Ana Ruiz ${time} that the boiler is fixed`;
  const mixed = { to: 'Ana', text: `Ruiz ${time} that the boiler is fixed` };

  it('the name is made whole and the time is when to send it', async () => {
    const args = await run(q, mixed, ['Ana Ruiz']);
    expect(args).toMatchObject({ to: 'Ana Ruiz', text: 'The boiler is fixed' });
    expect(parseWhen(String(args.at), now)).toMatchObject({ allDay: false });
    expect(question('message', args, q)).toBeNull();
  });

  it('with no such contact it is asked when, never sent now', async () => {
    const args = await run(q, mixed, ['Ana']);
    expect(question('message', args, q)).toEqual({ ask: ASK_SEND_WHEN });
  });

  it('a word after the name that is no name stays in the message', async () => {
    const args = await run('Text Ana Dinner is ready', { to: 'Ana', text: 'Dinner is ready' }, ['Ana Ruiz'], 'now'); // prettier-ignore
    expect(args).toEqual({ to: 'Ana', text: 'Dinner is ready' });
  });

  it('the person’s name said again in the message is not taken for a surname', async () => {
    const args = await run('Text Ana Ana Ruiz was here', { to: 'Ana', text: 'Ana Ruiz was here' }, ['Ana Ruiz'], 'now'); // prettier-ignore
    expect(args).toEqual({ to: 'Ana', text: 'Ana Ruiz was here' });
  });
});

it('a clock time neither the call nor the message holds is asked for, whatever the pass says', async () => {
  const q = 'Text Ana at 14:32 that the boiler is fixed';
  const { args } = await filled(q, { to: 'Ana', text: 'the boiler is fixed' }, { when: 'now' });
  expect(question('message', args, q)).toEqual({ ask: ASK_SEND_WHEN });
});

it('a time at the head of a message written without spaces is asked about', async () => {
  const q = 'アナに14時32分に直ったと送って';
  const { args } = await filled(q, { to: 'アナ', text: '14時32分に直った' }, { when: '14時32分' });
  expect(question('message', args, q)).toEqual({ ask: ASK_SEND_WHEN });
});

it('a day at the head of a message written without spaces stays the message’s', async () => {
  const q = 'アナに木曜は留守だと送って';
  const { args } = await filled(q, { to: 'アナ', text: '木曜は留守だ' }, { when: '木曜' });
  expect(question('message', args, q)).toBeNull();
});

it('a word that only joins the message on is no second name', async () => {
  const q = 'Schreib Ana, dass wir um 14:32 landen';
  const { args } = await filled(q, { to: 'Ana', text: 'dass wir um 14:32 landen' }, { when: 'um 14:32' }); // prettier-ignore
  expect(args).toEqual({ to: 'Ana', text: 'dass wir um 14:32 landen' });
});

it('a time copied only in part is sent at the whole of it', async () => {
  for (const [q, at, when] of [
    [
      'Text Ana on Thursday at ten to six that the boiler is fixed',
      'Thursday at ten',
      [24, 17, 50],
    ],
    [
      'Text Ana tomorrow at five past nine that the boiler is fixed',
      'tomorrow at five',
      [22, 9, 5],
    ],
    ['Text Ana tomorrow at nine that the boiler is fixed', 'tomorrow at nine', [22, 9, 0]],
  ] as const) {
    const { args } = await filled(q, { to: 'Ana', text: 'the boiler is fixed', at });
    const d = new Date(parseWhen(String(args.at), now)!.at);
    expect([q, d.getDate(), d.getHours() % 12, d.getMinutes()]).toEqual([q, when[0], when[1] % 12, when[2]]); // prettier-ignore
  }
});
