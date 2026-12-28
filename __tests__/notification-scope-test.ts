/**
 * Whose notifications a clear or snooze is for (notification-scope-logic.ts): a call that came
 * back with no app is all of them only when two more readings say so, an app the request names
 * is asked for once more among the apps it could be, and anything unsure asks which app. All of
 * them at once is a card of its own, every time (approval-logic.ts `everything`).
 */
import { cardActions, cardLines, gateFor, requestFor, riskOf } from '@/engine/approval-logic';
import { fillCall } from '@/engine/fill-call';
import { notificationsOf } from '@/engine/missed-logic';
import {
  appsMeant,
  ASK_WHICH,
  candidates,
  NAME_SYSTEM,
  type Notifying,
  parseName,
  parseScope,
  ENGLISH_SYSTEM,
  mayBeSnooze,
  FROM_SYSTEM,
  HOLD_SYSTEM,
  LATER_SYSTEM,
  parseFrom,
  SCOPE_SYSTEM,
  type ScopeNote,
  settledNotifications,
  whichNotifications,
  writtenIn,
} from '@/engine/notification-scope-logic';
import type { MessageThread } from '@/integrations/native';
import { matchApp } from '@/integrations/phone-controls-logic';

const on = { askBeforeApps: true, grantedForRequest: false, routine: false };
const off = { ...on, askBeforeApps: false };

const PHONE: Notifying = {
  waiting: ['Chatter', 'Postbox', '微信'],
  people: ['Ines', 'Book club'],
  installed: ['Chatter', 'Postbox', 'Kartenwelt', 'Яндекс Карты', '微信', 'Fotoğraflar'],
};

/** A model that answers each pass by its system prompt; counts what it was asked. */
const model = (o: {
  fill?: string;
  scope?: string;
  name?: string;
  from?: string;
  english?: Record<string, string>;
}) => {
  const asked: string[] = [];
  const ask = async (prompt: string, system: string) => {
    if (system === SCOPE_SYSTEM) {
      asked.push('scope');
      // The one-or-all reading sees the request alone.
      expect(prompt).not.toContain('Chatter');
      return o.scope ?? '';
    }
    if (system === FROM_SYSTEM) {
      asked.push('from');
      // The copy sees the request alone too.
      expect(prompt).not.toContain('Chatter');
      return o.from ?? '';
    }
    if (system === ENGLISH_SYSTEM) {
      asked.push('english');
      const name = /^Name: (.*)$/m.exec(prompt)?.[1] ?? '';
      return `English: ${o.english?.[name] ?? name}`;
    }
    if (system === NAME_SYSTEM) {
      asked.push('name');
      return o.name ?? '';
    }
    asked.push('fill');
    return o.fill ?? '';
  };
  return { ask, asked };
};

describe('all of them at once is a card of its own', () => {
  it('asks with the setting off, and after "Allow for this request"', () => {
    for (const act of ['snooze', 'clear']) {
      const r = riskOf('missed', { do: act });
      expect(r).toMatchObject({ propose: true, everything: true });
      expect(gateFor(r, off)).toBe('ask');
      expect(gateFor(r, on)).toBe('ask');
      expect(gateFor(r, { ...off, grantedForRequest: true })).toBe('ask');
      expect(gateFor(r, { ...on, grantedForRequest: true })).toBe('ask');
    }
  });
  it('an empty or blank app is all of them too', () => {
    expect(riskOf('missed', { do: 'snooze', from: '' }).everything).toBe(true);
    expect(riskOf('missed', { do: 'snooze', from: '  ' }).everything).toBe(true);
    expect(riskOf('missed', { do: 'snooze', from: 7 }).everything).toBe(true);
  });
  it("one app's is asked as before: with the setting on, not with it off", () => {
    const r = riskOf('missed', { do: 'snooze', from: 'Chatter' });
    expect(r.everything).toBeUndefined();
    expect(r.propose).toBeUndefined();
    expect(gateFor(r, on)).toBe('ask');
    expect(gateFor(r, off)).toBe('run');
    expect(gateFor(r, { ...on, grantedForRequest: true })).toBe('run');
  });
  it('a summary is a read and never a proposal', () => {
    expect(riskOf('missed', {})).toMatchObject({ risk: 'read' });
    expect(riskOf('missed', {}).everything).toBeUndefined();
    expect(riskOf('missed', { do: 'summary' }).everything).toBeUndefined();
  });
  it('the card says it is every notification and for how long', () => {
    const snooze = requestFor('missed', { do: 'snooze', minutes: 90 });
    expect(snooze.propose).toBe(true);
    expect(cardLines(snooze)).toEqual([
      'Snooze all notifications in Notifications',
      'Every waiting notification, from every app, not one app’s, will be snoozed for 90 minutes. They come back then.',
    ]);
    expect(cardActions(snooze).map((a) => a.label)).toEqual(['OK', 'Cancel']);
    // No time said: the hour it is snoozed for by default is on the card.
    expect(requestFor('missed', { do: 'snooze' }).content).toContain('for 1 hour');
    expect(requestFor('missed', { do: 'snooze', minutes: 120 }).content).toContain('for 2 hours');
    const clear = requestFor('missed', { do: 'clear' });
    expect(cardLines(clear)[0]).toBe('Clear all notifications in Notifications');
    expect(clear.content).toContain('will be cleared');
  });
  it("one app's card is the plain one", () => {
    const one = requestFor('missed', { do: 'snooze', from: 'Chatter', minutes: 30 });
    expect(one.propose).toBeUndefined();
    expect(cardLines(one)).toEqual([
      'Snooze notifications in Notifications',
      'from: Chatter\nfor: 30 minutes',
    ]);
  });
  it('a routine made with its own card still runs it', () => {
    expect(gateFor(riskOf('missed', { do: 'snooze' }), { ...on, routine: true })).toBe('run');
  });
});

describe('the readings', () => {
  it('reads one letter', () => {
    expect(parseScope('A')).toBe('one');
    expect(parseScope(' b.')).toBe('all');
    expect(parseScope('"C"')).toBe('other');
    expect(parseScope('Ａ')).toBe('one');
    expect(parseScope('All of them')).toBeNull();
    expect(parseScope('')).toBeNull();
  });
  it('finds a name the request writes, in any script, as whole words', () => {
    expect(writtenIn('Chatter ruhig stellen', 'chatter')).toBe(true);
    expect(writtenIn('quiet the postbox', 'Box')).toBe(false);
    expect(writtenIn('Заглуши Яндекс Карты на час', 'Яндекс Карты')).toBe(true);
    expect(writtenIn('微信的通知先停一下', '微信')).toBe(true);
    expect(writtenIn('Fotograflar bildirimlerini ertele', 'Fotoğraflar')).toBe(true);
    expect(writtenIn('anything', 'x')).toBe(false);
  });
  it('lists the apps waiting, the people written and the installed apps it could mean', () => {
    expect(candidates('hold what Ines sent and the kartenwelt ones', PHONE)).toEqual([
      'Chatter',
      'Postbox',
      '微信',
      'Ines',
      'Kartenwelt',
      // Filled up to six with another installed app.
      'Яндекс Карты',
    ]);
    // A short list is filled up with other installed apps.
    expect(candidates('hold all of it', { ...PHONE, waiting: ['Chatter'] })).toEqual([
      'Chatter',
      'Postbox',
      'Kartenwelt',
      'Яндекс Карты',
      '微信',
      'Fotoğraflar',
    ]);
    expect(candidates('hold all of it', { waiting: [], people: [], installed: [] })).toEqual([]);
    // The start of a label, as for opening an app.
    expect(appsMeant('nothing from karten for now', PHONE.installed)).toEqual(['Kartenwelt']);
    expect(appsMeant('hold all of it', PHONE.installed)).toEqual([]);
  });
  it('takes a listed name, or one the request writes; nothing from nowhere', () => {
    const names = ['Chatter', 'Postbox'];
    expect(parseName('NONE', 'q', names)).toBe('none');
    expect(parseName('chatter', 'the chatter ones', names)).toEqual({
      name: 'Chatter',
      listed: true,
    });
    expect(parseName('"Post"', 'the post ones', names)).toEqual({ name: 'Postbox', listed: true });
    expect(parseName('Zebra', 'hold the zebra pings', names)).toEqual({
      name: 'Zebra',
      listed: false,
    });
    expect(parseName('Zebra', 'hold the pings', names)).toBeNull();
    expect(parseName('Hold the pings for me, please.', 'Hold the pings for me, please.', [])).toBe(
      null,
    );
    expect(parseName('', 'q', names)).toBeNull();
  });
});

describe('whose notifications, settled', () => {
  const settle = async (
    q: string,
    args: Record<string, unknown>,
    o: { scope?: string; name?: string; from?: string; english?: Record<string, string> },
    phone: Notifying | null = PHONE,
  ) => {
    const m = model(o);
    let how: ScopeNote | undefined;
    const out = await settledNotifications(
      q,
      args,
      m.ask,
      phone ? () => phone : undefined,
      (h) => (how = h),
    );
    return { out, how, asked: m.asked };
  };
  it("a call that names one of the phone's apps, and a summary, go on with no pass", async () => {
    const one = await settle('q', { do: 'snooze', from: 'chatter' }, {});
    expect(one).toMatchObject({ out: { do: 'snooze', from: 'Chatter' }, asked: [] });
    expect((await settle('q', { since: 'x' }, {})).asked).toEqual([]);
    // Nothing known of the phone: the name stands as written.
    const bare = await settle('q', { do: 'snooze', from: 'Zebra' }, {}, null);
    expect(bare).toMatchObject({ out: { from: 'Zebra' }, asked: [] });
  });
  it("a name the pass gave that is none of the phone's is asked for once more", async () => {
    // The pass wrote another word of the request where the app goes.
    const fixed = await settle(
      'Hush postbox a while',
      { do: 'snooze', from: 'Hush' },
      { name: 'Postbox' },
    );
    expect(fixed).toMatchObject({
      out: { from: 'Postbox' },
      how: 'named by the fill, asked again',
      asked: ['name'],
    });
    // An app that is not on the phone stays the app: never all, never another one.
    for (const name of ['Zebra', 'NONE', '', 'Giraffe']) {
      const kept = await settle('no zebra pings', { do: 'clear', from: 'Zebra' }, { name });
      expect(kept.out).toEqual({ do: 'clear', from: 'Zebra' });
    }
  });
  it('a summary of all with a length is a snooze when the request reads as one', async () => {
    const run = (letter: string) =>
      settledNotifications('zzz 20', { do: 'summary', minutes: 20 }, async (_p, system) =>
        system === HOLD_SYSTEM ? letter : system === FROM_SYSTEM ? 'ALL' : 'NONE',
      );
    expect(await run('A')).toMatchObject({ do: 'snooze', minutes: 20 });
    expect(await run('C')).toMatchObject({ do: 'summary', minutes: 20 });
  });
  it('an app the request writes that is not on the phone is not swapped for one that is', async () => {
    const call = { do: 'snooze', from: 'Zebra' };
    const kept = await settle('quiet the zebra pings', call, { name: 'Postbox' });
    expect(kept).toMatchObject({
      out: { from: 'Zebra' },
      how: 'named by the fill',
      asked: ['name', 'english', 'english'],
    });
    // Its name in English is one of the phone's, though the list's reading found nothing.
    const found = await settle('quiet the zebra pings', call, {
      name: 'NONE',
      english: { Zebra: 'Postbox' },
    });
    expect(found).toMatchObject({ out: { from: 'Postbox' }, asked: ['name', 'english'] });
    // The same app in another language: one name in English, whichever of the two is translated.
    for (const english of [{ Zebra: 'Postbox' }, { Zebra: 'Mails', Postbox: 'Mail' }] as Record<
      string,
      string
    >[]) {
      const same = await settle('quiet the zebra pings', call, { name: 'Postbox', english });
      expect(same.out).toMatchObject({ from: 'Postbox' });
    }
  });
  it('all of them stands when no name is found and the copy says all, with no letter asked', async () => {
    const r = await settle(
      'hold the lot for a while',
      { do: 'snooze', minutes: 20 },
      { name: 'NONE', from: 'ALL' },
    );
    expect(r).toMatchObject({
      out: { do: 'snooze', minutes: 20 },
      how: 'all, read twice',
      asked: ['name', 'from'],
    });
    expect('from' in r.out).toBe(false);
  });
  it('an app the pass dropped is asked for once more and put back', async () => {
    const r = await settle(
      'no chatter pings for a while',
      { do: 'snooze', minutes: 20 },
      { name: 'Chatter', scope: 'B' },
    );
    expect(r).toMatchObject({
      out: { do: 'snooze', minutes: 20, from: 'Chatter' },
      how: 'name asked again',
      // One of the phone's apps: the letter is not asked.
      asked: ['name'],
    });
  });
  it('an app written in another script is put back as the phone names it', async () => {
    const r = await settle('微信的先别响', { do: 'snooze' }, { name: '微信' });
    expect(r.out).toEqual({ do: 'snooze', from: '微信' });
  });
  it('an app that is not on the phone stays the app, with no letter asked: never all', async () => {
    const one = await settle('no zebra pings', { do: 'clear' }, { name: 'Zebra', scope: 'B' });
    expect(one).toMatchObject({ out: { do: 'clear', from: 'Zebra' }, asked: ['name'] });
  });
  it("one of the phone's that the request does not write needs the letter to say one", async () => {
    // Another word for the app, or a guess from the list.
    const q = 'no letters from the mail thing for a while';
    const one = await settle(q, { do: 'snooze' }, { name: 'Postbox', scope: 'A' });
    expect(one).toMatchObject({ out: { from: 'Postbox' }, asked: ['name', 'from', 'scope'] });
    for (const scope of ['B', 'C', '']) {
      const r = await settle(q, { do: 'snooze' }, { name: 'Postbox', scope });
      expect([scope, r.out.from]).toEqual([scope, ASK_WHICH]);
    }
  });
  it('an app that is not on the phone and left out of the name reading is never all', async () => {
    // The letter leans to all; the name the request writes stands over it.
    const o = { name: 'NONE', from: 'Zebra', scope: 'B' };
    const r = await settle('everything from Zebra can wait', { do: 'snooze' }, o);
    expect(r).toMatchObject({ out: { do: 'snooze', from: 'Zebra' }, asked: ['name', 'from'] });
  });
  it('an app named in another language is the one of the phone the name reading gives', async () => {
    const o = { name: 'Postbox', from: 'Buzón', scope: 'B' };
    const r = await settle('Aparta los avisos del Buzón', { do: 'snooze' }, o);
    expect(r).toMatchObject({ out: { from: 'Postbox' }, asked: ['name', 'from'] });
    // The copy says all of them: at odds, so the letter must say one, else it is asked.
    const odd = { name: 'Postbox', from: 'ALL' };
    const q = 'Aparta los avisos';
    expect((await settle(q, { do: 'snooze' }, { ...odd, scope: 'A' })).out.from).toBe('Postbox');
    expect((await settle(q, { do: 'snooze' }, { ...odd, scope: 'B' })).out.from).toBe(ASK_WHICH);
  });
  it('the request copied back is asked about, never all on the letter alone', async () => {
    const q = 'everything from Zebra can wait';
    const o = { name: 'NONE', from: q, scope: 'B' };
    expect((await settle(q, { do: 'snooze' }, o)).out.from).toBe(ASK_WHICH);
    // Words from nowhere: the letter may say all of them.
    const r = await settle('hold the lot', { do: 'snooze' }, { ...o, from: 'Wecker' });
    expect(r.how).toBe('all, read twice');
  });
  it('a copy the request does not bear out is no reading', () => {
    expect(parseFrom('ALL', 'q')).toBe('all');
    expect(parseFrom('From: ALL', 'q')).toBe('all');
    expect(parseFrom('From: Zebra', 'the Zebra ones')).toEqual({ name: 'Zebra' });
    expect(parseFrom('Zebra', 'nic ze Zebry na razie')).toBeNull();
    expect(parseFrom('Postbox', 'nic z Postboxa na razie')).toEqual({ name: 'Postbox' });
    expect(parseFrom('微信', '微信的先别响')).toEqual({ name: '微信' });
    // A worked case's name, the request copied back, nothing.
    expect(parseFrom('Wecker', 'hold the lot')).toBeNull();
    expect(parseFrom('hold the lot for now', 'hold the lot for now')).toBe('unsure');
    expect(parseFrom('', 'q')).toBeNull();
  });
  it('no name read beside "all" is all only when nothing waiting is written in the request', async () => {
    const o = { name: 'NONE', scope: 'B' };
    expect((await settle('no chatter pings', { do: 'snooze' }, o)).out.from).toBe(ASK_WHICH);
    expect((await settle('nothing Ines sends', { do: 'snooze' }, o)).out.from).toBe(ASK_WHICH);
    // With an ending a language puts on a name.
    expect((await settle('bez powiadomień z Chattera', { do: 'snooze' }, o)).out.from).toBe(
      ASK_WHICH,
    );
    // An installed app with nothing waiting does not stand in the way.
    const all = await settle('quiet on my kartenwelt phone', { do: 'snooze' }, o);
    expect(all.how).toBe('all, read twice');
    expect('from' in all.out).toBe(false);
  });
  it('no name read beside "one": the one name code finds, else asked', async () => {
    const o = { name: 'NONE', scope: 'A' };
    expect((await settle('wycisz Kartenweltu na chwilę', { do: 'snooze' }, o)).out.from).toBe(
      'Kartenwelt',
    );
    expect((await settle('no zebra pings', { do: 'snooze' }, o)).out.from).toBe(ASK_WHICH);
    expect((await settle('chatter and postbox both', { do: 'snooze' }, o)).out.from).toBe(
      ASK_WHICH,
    );
  });
  it('unsure asks which app', async () => {
    for (const o of [
      { name: '' },
      { name: 'Giraffe' },
      { name: 'NONE', scope: '' },
      { name: 'NONE', scope: 'C' },
      { name: 'NONE', scope: 'A' },
      { name: 'NONE', scope: 'maybe' },
    ]) {
      const r = await settle('no zebra pings', { do: 'snooze' }, o);
      expect([o, r.out.from]).toEqual([o, ASK_WHICH]);
    }
  });
  it('the app written as what to find is the app, with no pass', async () => {
    const r = await settle(
      'postbox bildirimlerini ertele',
      { do: 'snooze', about: 'Postbox bildirimleri' },
      {},
    );
    expect(r).toMatchObject({
      out: { do: 'snooze', from: 'Postbox' },
      how: 'name found where "what to find" goes',
      asked: [],
    });
    // Words that are no app of the phone's: read like any call with no app.
    const none = await settle('q', { do: 'snooze', about: 'parcel' }, { name: 'NONE', scope: 'B' });
    expect(none.asked).toEqual(['name', 'from', 'scope']);
  });
  it('a clear for a length of time is a snooze', async () => {
    // With no operation, or a summary of one app's with no start: the same.
    for (const does of [{}, { do: 'summary' }])
      expect((await settle('q', { ...does, from: 'Chatter', minutes: 25 }, {})).out).toEqual({
        do: 'snooze',
        from: 'Chatter',
        minutes: 25,
      });
    const summary = { do: 'summary', minutes: 25 };
    expect((await settle('q', summary, {})).out).toEqual(summary);
    const r = await settle('q', { do: 'clear', from: 'Chatter', minutes: 25 }, {});
    expect(r.out).toEqual({ do: 'snooze', from: 'Chatter', minutes: 25 });
    expect((await settle('q', { do: 'clear', from: 'Chatter' }, {})).out.do).toBe('clear');
  });
  it('with nothing known of the phone the name is the request’s own word', async () => {
    const r = await settle('no zebra pings', { do: 'snooze' }, { name: 'zebra', scope: 'A' }, null);
    expect(r.out).toEqual({ do: 'snooze', from: 'zebra' });
  });
  it('a model that fails is unsure, never all', async () => {
    const out = await settledNotifications('no chatter pings', { do: 'snooze' }, async () => {
      throw new Error('no model');
    });
    expect(out.from).toBe(ASK_WHICH);
  });
});

describe('the argument step', () => {
  const now = new Date(2026, 10, 28, 10, 0);
  it('puts back the app the pass left out', async () => {
    const m = model({ fill: '{"do":"snooze","minutes":15}', scope: 'A', name: 'Postbox' });
    const notes: string[] = [];
    const g = await fillCall('a quarter of an hour without postbox pings', 'missed', {
      ask: m.ask,
      now,
      notifying: () => PHONE,
      onScope: (how, before) => notes.push(`${how} ${JSON.stringify(before)}`),
    });
    expect(g).toMatchObject({
      tool: 'missed',
      args: { do: 'snooze', minutes: 15, from: 'Postbox' },
    });
    expect(m.asked).toEqual(['fill', 'name']);
    expect(notes).toEqual(['name asked again {"do":"snooze","minutes":15}']);
  });
  it('a pass that names the app costs nothing more', async () => {
    const m = model({ fill: '{"do":"snooze","from":"Postbox","minutes":15}' });
    const g = await fillCall('a quarter of an hour without postbox pings', 'missed', {
      ask: m.ask,
      now,
    });
    expect(g?.args).toEqual({ do: 'snooze', from: 'Postbox', minutes: 15 });
    expect(m.asked).toEqual(['fill']);
  });
  it('a summary costs nothing more', async () => {
    const m = model({ fill: '{"do":"summary"}' });
    await fillCall('what came in over lunch', 'missed', { ask: m.ask, now });
    expect(m.asked).toEqual(['fill']);
  });
});

describe('put off, where the pass wrote told or cleared', () => {
  const settled = async (
    call: Record<string, unknown>,
    letter: string,
    how: { held?: boolean; moved?: boolean } = {},
  ) => {
    let asked = 0;
    const out = await settledNotifications(
      'zzz qqq vvv',
      call,
      async (_p, system) => {
        const read = system === (call.do === 'clear' ? LATER_SYSTEM : HOLD_SYSTEM);
        if (read) asked++;
        return read ? letter : system === NAME_SYSTEM ? 'NONE' : 'ALL';
      },
      () => PHONE,
      undefined,
      how,
    );
    return { does: out.do, asked };
  };
  it('all of them are cleared only when no reading says put off', async () => {
    expect(await settled({ do: 'clear' }, 'A')).toEqual({ does: 'snooze', asked: 1 });
    for (const letter of ['B', ''])
      expect(await settled({ do: 'clear' }, letter)).toEqual({ does: 'clear', asked: 1 });
  });
  it('a summary that came from a routine is read, a plain one is not', async () => {
    const moved = await settled({ do: 'summary' }, 'A', { moved: true });
    expect(moved).toEqual({ does: 'snooze', asked: 1 });
    expect(await settled({ do: 'summary' }, 'A')).toEqual({ does: 'summary', asked: 0 });
  });
  it('a request read as put off already is not asked again', async () => {
    const held = await settled({ do: 'summary', since: 5 }, '', { held: true });
    expect(held).toEqual({ does: 'snooze', asked: 0 });
  });
});

describe('asked which, before any card', () => {
  it('asks for the marker and for a sentence in the slot', () => {
    expect(whichNotifications('missed', { do: 'snooze', from: ASK_WHICH }, 'q')).toBe(
      'Which notifications should I snooze, and for how long? Name an app or a person, or say all.',
    );
    expect(
      whichNotifications(
        'missed',
        { do: 'clear', from: 'hold the pings for me' },
        'hold the pings for me',
      ),
    ).toContain('clear');
  });
  it('does not ask for a name, for all of them, for a summary or for another tool', () => {
    expect(whichNotifications('missed', { do: 'snooze', from: 'Chatter' }, 'q')).toBeNull();
    expect(whichNotifications('missed', { do: 'snooze' }, 'q')).toBeNull();
    expect(whichNotifications('missed', { from: ASK_WHICH }, 'q')).toBeNull();
    expect(whichNotifications('calls', { do: 'clear', from: ASK_WHICH }, 'q')).toBeNull();
  });
});

describe('an app found by name, in any script', () => {
  const apps = PHONE.installed.map((label) => ({ label, pkg: label }));
  it('finds labels that are not Latin letters, and ones with accents', () => {
    expect(matchApp('яндекс', apps)?.label).toBe('Яндекс Карты');
    expect(matchApp('微信', apps)?.label).toBe('微信');
    expect(matchApp('fotograflar', apps)?.label).toBe('Fotoğraflar');
    expect(matchApp('карты', apps)?.label).toBe('Яндекс Карты');
    expect(matchApp('!!', apps)).toBeNull();
  });
  const t = (app: string, sender = ''): MessageThread => ({
    key: `${app}:${sender}`,
    pkg: app,
    app,
    conversation: '',
    sender,
    text: 'x',
    at: 1,
    canReply: false,
  });
  it("a short form of an app's name is that app's notifications; no name is never all", () => {
    const threads = [t('Kartenwelt'), t('Chatter', 'Ines'), t('Postbox')];
    expect(notificationsOf(threads, 'karten').map((x) => x.app)).toEqual(['Kartenwelt']);
    expect(notificationsOf(threads, 'Ines').map((x) => x.app)).toEqual(['Chatter']);
    expect(notificationsOf(threads, 'Zebra')).toEqual([]);
    expect(notificationsOf(threads, ASK_WHICH)).toEqual([]);
    expect(notificationsOf(threads, null)).toHaveLength(3);
  });
});

describe('a call that looks like notifications put off', () => {
  const q = 'Zzz qqq 12 vvv';
  it('is a reminder or routine that says the request itself', () => {
    expect(mayBeSnooze('reminder', { what: 'zzz qqq, 12 vvv' }, q)).toBe(true);
    expect(mayBeSnooze('reminder', { what: 'vvv' }, q)).toBe(false);
    expect(mayBeSnooze('reminder', { what: 'zzz qqq, 12 vvv', repeat: 'daily' }, q)).toBe(false);
    expect(mayBeSnooze('routine', { do: 'add', instruction: q }, q)).toBe(true);
    expect(mayBeSnooze('routine', { do: 'delete', instruction: q }, q)).toBe(false);
    expect(mayBeSnooze('todo_list', { do: 'add', title: q }, q)).toBe(true);
  });
  it('is an alarm snoozed, with no time, or at an hour nobody said', () => {
    expect(mayBeSnooze('alarm', { do: 'snooze' }, q)).toBe(true);
    expect(mayBeSnooze('alarm', { do: 'set' }, q)).toBe(true);
    expect(mayBeSnooze('alarm', { time: '10:12' }, q)).toBe(true);
    expect(mayBeSnooze('alarm', { time: '19:00' }, 'zzz 7')).toBe(false);
    expect(mayBeSnooze('alarm', { do: 'cancel' }, q)).toBe(false);
    expect(mayBeSnooze('timer', { minutes: 12 }, q)).toBe(false);
  });
});

describe('fillCall never sets up something else for a snooze', () => {
  const run = (letter: string, missed: string) =>
    fillCall('zzz qqq 12 vvv', 'reminder', {
      ask: async (prompt, system) =>
        system === HOLD_SYSTEM
          ? letter
          : system.includes('missed') || prompt.includes('missed')
            ? missed
            : '{"what":"zzz qqq 12 vvv"}',
    });
  it('the notifications take the request when it reads as theirs', async () => {
    const g = await run('A', '{"do":"snooze","from":"zzz","minutes":12}');
    expect(g).toMatchObject({ tool: 'missed', args: { do: 'snooze', from: 'zzz', minutes: 12 } });
  });
  it('with no clear reading, or no usable call, the person is asked which and how long', async () => {
    for (const g of [await run('', ''), await run('A', '{"none":true}')]) {
      expect(g).toMatchObject({ tool: 'missed' });
      expect(whichNotifications('missed', g!.args, 'zzz qqq 12 vvv')).toMatch(/for how long/);
    }
  });
  it('a timer whose request names an app of the phone is read once more', async () => {
    let asked = 0;
    const timer = (q: string) =>
      fillCall(q, 'timer', {
        notifying: () => PHONE,
        ask: async (_p, system) => {
          if (system !== HOLD_SYSTEM) return '{"minutes":12}';
          asked++;
          return 'C';
        },
      });
    expect(await timer('zzz 12')).toMatchObject({ tool: 'timer' });
    expect(asked).toBe(0);
    expect(await timer('zzz Postbox 12')).toMatchObject({ tool: 'timer' });
    expect(asked).toBe(1);
  });
  it('anything else keeps its call', async () => {
    expect(await run('C', '')).toMatchObject({ tool: 'reminder' });
  });
});
