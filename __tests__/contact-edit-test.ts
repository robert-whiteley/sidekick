/**
 * Changing and deleting a contact: the card states exactly what changes or which contact goes,
 * nothing is written before the tap, and the permission is asked in place.
 */
import {
  changeCard,
  changedLine,
  contactChanges,
  type ContactNow,
  deleteCard,
  pickContact,
  whichOne,
} from '@/integrations/contact-edit-logic';
import { planChangeContact, planDeleteContact, planSaveContact } from '@/integrations/contact-edit';
import { isGone } from '@/integrations/open-item';
import { setActivitySink } from '@/engine/activity';
import type { ActivityEntry } from '@/engine/activity-logic';
import { resetContinue } from '@/engine/continue-request';
import { APPROVE_ARM_MS, notices } from '@/engine/notices';
import { settingById } from '@/engine/settings-registry';
import { integration } from '@/integrations/registry';
import { setPrefsStore, setSwitch } from '@/integrations/prefs';
import { NOT_IN_ROUTINES, toolByName } from '@/engine/tools-logic';

const mockPhone = {
  granted: false,
  refuse: false,
  asked: 0,
  form: [] as string[],
  contacts: [] as (ContactNow & { phoneIds?: string[] })[],
  calls: [] as string[],
};

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/integrations/native', () => ({ integrationsNative: () => null }));
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Linking: { openSettings: async () => {} },
  PermissionsAndroid: {
    check: async () => mockPhone.granted,
    requestMultiple: async (ps: string[]) => {
      mockPhone.asked++;
      mockPhone.granted = !mockPhone.refuse;
      return Object.fromEntries(ps.map((p) => [p, mockPhone.refuse ? 'denied' : 'granted']));
    },
  },
}));
jest.mock('expo-contacts', () => {
  class Contact {
    id: string;
    constructor(id: string) {
      this.id = id;
    }
    static async getAllDetails() {
      return mockPhone.contacts.map((c) => ({
        id: c.id,
        fullName: c.name,
        nickname: null,
        phones: c.phones.map((number, i) => ({ id: `p${i}`, number })),
        emails: c.emails.map((address, i) => ({ id: `e${i}`, address })),
        company: c.company,
      }));
    }
    async getPhones() {
      return [{ id: 'p0', number: 'old', label: 'mobile' }];
    }
    async getEmails() {
      return [{ id: 'e0', address: 'old' }];
    }
    async updatePhone(p: { id: string; number: string }) {
      mockPhone.calls.push(`updatePhone ${this.id} ${p.id} ${p.number}`);
    }
    async addPhone(p: { number: string }) {
      mockPhone.calls.push(`addPhone ${this.id} ${p.number}`);
    }
    async updateEmail(e: { id: string; address: string }) {
      mockPhone.calls.push(`updateEmail ${this.id} ${e.address}`);
    }
    async addEmail(e: { address: string }) {
      mockPhone.calls.push(`addEmail ${this.id} ${e.address}`);
    }
    async patch(p: { givenName?: string; familyName?: string | null }) {
      mockPhone.calls.push(`patch ${this.id} ${p.givenName}|${p.familyName}`);
    }
    async setCompany(c: string) {
      mockPhone.calls.push(`setCompany ${this.id} ${c}`);
    }
    async delete() {
      mockPhone.calls.push(`delete ${this.id}`);
    }
    static async create(c: {
      givenName: string;
      familyName?: string;
      phones?: { number: string }[];
      dates?: { label: string; date: { day: number; month: number } }[];
    }) {
      const dates = (c.dates ?? []).map((d) => ` ${d.label} ${d.date.day}/${d.date.month}`);
      mockPhone.calls.push(
        `create ${c.givenName}|${c.familyName} ${(c.phones ?? []).map((p) => p.number).join(',')}${dates.join('')}`,
      );
      return new Contact('42');
    }
    static presentCreateForm(c: { givenName: string; phones?: { number: string }[] }) {
      mockPhone.form.push(`${c.givenName} ${(c.phones ?? []).map((p) => p.number).join(',')}`);
      return new Promise<boolean>(() => {}); // open until the person closes it
    }
  }
  return {
    Contact,
    ContactField: {
      FULL_NAME: 'fullName',
      NICKNAME: 'nickname',
      PHONES: 'phones',
      EMAILS: 'emails',
      COMPANY: 'company',
    },
    getPermissionsAsync: async () => ({ status: 'granted' }),
  };
});

const sam: ContactNow = {
  id: '7',
  name: 'Sam Taylor',
  phones: ['07700 900123'],
  emails: [],
  company: null,
};
const jo: ContactNow = {
  id: '8',
  name: 'Jo Marsh',
  phones: ['07700 900001', '020 7946 0000'],
  emails: ['jo@example.org'],
  company: 'Acme',
};

const rows: ActivityEntry[] = [];
const settle = () => new Promise((r) => setTimeout(r, 0));
const card = () => notices.all.find((n) => n.kind === 'decision');
const tap = async () => {
  const c = card()!;
  expect(notices.act(c.key, 'go', (c.armAt ?? 0) + 1)).toBe(true);
  await settle();
  await settle();
};

beforeEach(() => {
  const kv = new Map<string, string>();
  setPrefsStore({ get: (k) => kv.get(k) ?? null, set: (k, v) => void kv.set(k, v) });
  resetContinue();
  for (const n of [...notices.all]) notices.dismiss(n.key);
  rows.length = 0;
  setActivitySink(async (e) => void rows.push(e));
  mockPhone.granted = true;
  mockPhone.asked = 0;
  mockPhone.contacts = [sam, jo];
  mockPhone.calls = [];
  mockPhone.form = [];
});
afterAll(() => setActivitySink(null));

describe('which contact, and what changes', () => {
  it('picks the one contact a name means, and asks when several match', () => {
    expect(pickContact('sam taylor', [sam, jo])).toEqual({ kind: 'one', contact: sam });
    expect(pickContact('Jo', [sam, jo])).toEqual({ kind: 'one', contact: jo });
    const sam2 = { ...sam, id: '9', name: 'Sam Jones' };
    expect(pickContact('Sam', [sam, sam2, jo])).toEqual({
      kind: 'many',
      names: ['Sam Taylor', 'Sam Jones'],
    });
    expect(pickContact('Zed', [sam, jo])).toEqual({ kind: 'none' });
    expect(whichOne('Sam', ['Sam Taylor', 'Sam Jones'])).toBe(
      'There are 2 contacts that match "Sam": Sam Taylor, Sam Jones. Say the full name.',
    );
  });

  it('only what was said and differs changes; one number is replaced, several are added to', () => {
    expect(contactChanges(sam, { phone: '07700 900456' })).toEqual([
      { field: 'phone', from: '07700 900123', to: '07700 900456', add: false },
    ]);
    // The same number written another way is no change.
    expect(contactChanges(sam, { phone: '07700900123' })).toEqual([]);
    expect(contactChanges(jo, { phone: '07700 900999', email: 'JO@example.org' })).toEqual([
      { field: 'phone', from: null, to: '07700 900999', add: true },
    ]);
    expect(contactChanges(sam, { newName: 'Sam Taylor-Reed', company: 'Acme', email: '' })).toEqual(
      [
        { field: 'name', from: 'Sam Taylor', to: 'Sam Taylor-Reed', add: false },
        { field: 'company', from: null, to: 'Acme', add: false },
      ],
    );
  });

  it('the cards say exactly what changes, and which contact is deleted', () => {
    const changes = contactChanges(sam, { phone: '07700 900456', company: 'Acme' });
    expect(changeCard(sam, changes).card).toBe(
      'Change Sam Taylor in your contacts?\n• Phone: 07700 900123 → 07700 900456\n• Company: add Acme\nNothing else about the contact changes.',
    );
    expect(changeCard(jo, contactChanges(jo, { phone: '07700 900999' })).card).toMatch(
      /Phone: add 07700 900999 \(the 2 already there stay\)/,
    );
    expect(changedLine(sam, changes)).toBe(
      'Changed Sam Taylor in your contacts: Phone: 07700 900123 → 07700 900456; Company: add Acme.',
    );
    expect(deleteCard(jo).card).toBe(
      "Delete 1 contact: Jo Marsh (07700 900001, 020 7946 0000, jo@example.org, Acme)? It is removed from your phone's contacts and from the account they sync with. Sidekick can't bring it back.",
    );
  });
});

describe('from the chat', () => {
  it('a change is written only after the tap, then recorded and opens the contact', async () => {
    const p = await planChangeContact('Sam Taylor', { phone: '07700 900456' });
    expect(p).toMatchObject({
      kind: 'reply',
      text: 'Here is what would change for Sam Taylor: Phone: 07700 900123 → 07700 900456. Tap Change on the card to do it.',
      links: [{ open: 'contact:7' }],
    });
    // A confirmation card: the button works after a short delay and the card expires.
    expect(card()).toMatchObject({ actions: [{ label: 'Change', id: 'go' }] });
    expect(card()!.armAt! - card()!.at).toBe(APPROVE_ARM_MS);
    expect(card()!.expiresAt).toBeGreaterThan(card()!.armAt!);
    expect(mockPhone.calls).toEqual([]);
    await tap();
    expect(mockPhone.calls).toEqual(['updatePhone 7 p0 07700 900456']);
    expect(notices.all.find((n) => n.kind === 'info')).toMatchObject({
      text: 'Changed Sam Taylor in your contacts: Phone: 07700 900123 → 07700 900456. Tap to open.',
      open: 'contact:7',
    });
    expect(rows).toMatchObject([
      {
        tool: 'change_contact',
        kind: 'contact',
        app: 'Contacts',
        item: 'Sam Taylor',
        open: 'contact:7',
        status: 'done',
      },
    ]);
  });

  // Pixel 5, d00fc85: a second change to a contact's number must make its own card, not reuse the
  // first one's (its number, or the card left from before).
  it('a second change builds a new card with its own number; the first card is gone', async () => {
    await planChangeContact('Sam Taylor', { phone: '07700 900456' });
    const first = card()!.key;
    const p = await planChangeContact('Sam Taylor', { phone: '07700 900789' });
    expect(p).toMatchObject({ text: expect.stringContaining('07700 900123 → 07700 900789') });
    expect(card()!.key).not.toBe(first);
    expect(notices.all.filter((n) => n.actions?.some((x) => x.label === 'Change'))).toHaveLength(1);
    await tap();
    expect(mockPhone.calls).toEqual(['updatePhone 7 p0 07700 900789']);
  });

  it('a delete names the one contact, and deletes only after the tap', async () => {
    const p = await planDeleteContact('Jo Marsh');
    expect(p).toMatchObject({
      kind: 'reply',
      text: expect.stringMatching(/^This would delete Jo Marsh \(/),
    });
    expect(card()!.text).toMatch(/^Delete 1 contact: Jo Marsh \(/);
    expect(card()).toMatchObject({ actions: [{ label: 'Delete', id: 'go' }] });
    expect(mockPhone.calls).toEqual([]);
    await tap();
    expect(mockPhone.calls).toEqual(['delete 8']);
    expect(rows).toMatchObject([{ tool: 'delete_contact', item: 'Jo Marsh', status: 'done' }]);
  });

  const zed = {
    name: 'Zed Testperson',
    phone: '01632 960001',
    email: '',
    address: '',
    birthday: null,
  };

  it('a new contact: the card states what is saved and the tap writes it directly', async () => {
    const p = await planSaveContact({ ...zed, birthday: { day: 12, month: 3 } });
    expect(p).toEqual({
      kind: 'reply',
      text: 'Tap Save on the card to add Zed Testperson (01632 960001, 12 March) to your contacts.',
    });
    expect(card()!.text).toBe(
      "Add Zed Testperson (01632 960001, 12 March) to your contacts? It is saved in your phone's contacts and the account they sync with.",
    );
    expect(mockPhone.calls).toEqual([]);
    await tap();
    expect(mockPhone.calls).toEqual(['create Zed|Testperson 01632 960001 birthday 12/3']);
    expect(mockPhone.form).toEqual([]);
    expect(notices.all.find((n) => n.kind === 'info')).toMatchObject({
      text: 'Saved Zed Testperson (01632 960001, 12 March) in your contacts. Tap to open.',
      open: 'contact:42',
    });
    expect(rows).toMatchObject([{ tool: 'add_contact', status: 'done', open: 'contact:42' }]);
  });

  it('a new contact before the permission: the tap asks for it, then writes', async () => {
    mockPhone.granted = false;
    expect(await planSaveContact(zed)).toMatchObject({ text: expect.stringMatching(/^Tap Save/) });
    expect(mockPhone.asked).toBe(0);
    await tap();
    expect(mockPhone.asked).toBe(1);
    expect(mockPhone.calls).toEqual(['create Zed|Testperson 01632 960001']);
  });

  it('a new contact with the permission refused: the Contacts app opens filled in', async () => {
    mockPhone.granted = false;
    mockPhone.refuse = true;
    try {
      await planSaveContact(zed);
      const c = card()!;
      expect(notices.act(c.key, 'go', (c.armAt ?? 0) + 1)).toBe(true);
      // The filled-in screen counts as open once it has not failed for a moment.
      await new Promise((r) => setTimeout(r, 1400));
      expect(mockPhone.calls).toEqual([]);
      expect(mockPhone.form).toEqual(['Zed 01632 960001']);
      expect(notices.all.find((n) => n.kind === 'info')?.text).toBe(
        "Sidekick isn't allowed to change contacts, so your Contacts app is open with Zed Testperson (01632 960001) filled in. Tap Save there to keep it.",
      );
      expect(rows).toMatchObject([{ tool: 'add_contact', status: 'done', open: null }]);
    } finally {
      mockPhone.refuse = false;
    }
  });

  it('a new contact with changing contacts switched off: no card, the caller opens the form', async () => {
    setSwitch('contacts', 'write', false);
    expect(await planSaveContact(zed)).toBeNull();
    expect(card()).toBeUndefined();
  });

  it('a deleted contact’s Open button goes from the chat', async () => {
    await planDeleteContact('Sam Taylor');
    expect(isGone('contact:7')).toBe(false);
    await tap();
    expect(isGone('contact:7')).toBe(true);
  });

  it('nothing to change, an unknown name or several matches: said, with no card', async () => {
    expect(await planChangeContact('Sam Taylor', { phone: '07700 900123' })).toMatchObject({
      text: 'Sam Taylor already has that in your contacts.',
    });
    expect(await planDeleteContact('Zed')).toMatchObject({
      text: 'I can\'t find "Zed" in your contacts.',
    });
    mockPhone.contacts = [sam, { ...sam, id: '9', name: 'Sam Jones' }];
    expect(await planDeleteContact('Sam')).toMatchObject({
      text: expect.stringMatching(/^There are 2 contacts that match "Sam"/),
    });
    expect(card()).toBeUndefined();
    expect(mockPhone.calls).toEqual([]);
  });

  it('asks for the permission in place the first time, with its own Allow card', async () => {
    mockPhone.granted = false;
    const p = await planDeleteContact('Jo Marsh');
    expect(p).toMatchObject({
      kind: 'reply',
      text: expect.stringMatching(
        /^Sidekick needs permission to change contacts to delete a contact\. Tap Allow below/,
      ),
    });
    expect(card()).toMatchObject({ actions: [{ label: 'Allow', id: 'go' }] });
    expect(card()!.text).toMatch(/only after you confirm each one/);
    notices.act(card()!.key, 'go');
    await settle();
    expect(mockPhone.asked).toBe(1);
    expect(mockPhone.calls).toEqual([]);
    expect(rows.map((r) => [r.kind, r.item, r.status])).toEqual([
      ['permission', 'Permission to change contacts', 'asked'],
      ['permission', 'Permission to change contacts', 'done'],
    ]);
  });

  it('has its switch, its registry entry and its row in Settings → Connections', async () => {
    setSwitch('contacts', 'write', false);
    expect(await planDeleteContact('Jo Marsh')).toMatchObject({
      text: 'Changing contacts is off in Settings → Connections → Contacts.',
    });
    expect(settingById('contacts_write_access')).toMatchObject({
      section: 'connections',
      risk: 'critical',
    });
    expect(settingById('contacts_write_access')!.detail).toBeTruthy();
    expect(integration('contacts')!.access).toEqual(['contacts', 'contactsWrite']);
  });

  it('is never run by a routine, and the tools say they confirm first', () => {
    for (const name of ['change_contact', 'delete_contact']) {
      expect(NOT_IN_ROUTINES.has(name)).toBe(true);
      expect(toolByName(name)!.desc).toMatch(/I confirm on a card first/);
    }
  });
});
