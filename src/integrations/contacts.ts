/**
 * Finds the person named in a request ("Sam", "Mum", "Dr Patel") in the phone's contacts.
 * Asks for the Contacts permission the first time (in context). Read-only.
 */
import { whileAsking } from '@/engine/permission-guard';
import { isOn } from './prefs';
import { sameNumber } from './sms-logic';

export type ContactMatch = {
  name: string;
  phones: string[];
  emails: string[];
  nickname?: string | null;
};

const FAMILY: Record<string, string[]> = {
  mum: ['mum', 'mom', 'mummy', 'mother', 'mam', 'ma'],
  dad: ['dad', 'daddy', 'father', 'pa'],
  nan: ['nan', 'nana', 'nanna', 'gran', 'granny', 'grandma'],
  grandad: ['grandad', 'grandpa', 'grandfather'],
};

function norm(s: string): string {
  return (
    s
      .normalize('NFKD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      // Any script: a name in Japanese was nothing at all, and so matched every other one.
      .replace(/[^\p{L}\p{N} ]/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

function aliases(name: string): string[] {
  const n = norm(name);
  for (const group of Object.values(FAMILY)) if (group.includes(n)) return group;
  return [n];
}

/**
 * The best contact for a spoken name: exact full name or nickname, then a unique first-name
 * match, then a unique "starts with". Several equal matches → null (the card asks who).
 */
export function bestContact(said: string, list: ContactMatch[]): ContactMatch | null {
  const top = topContacts(said, list);
  return top.length === 1 ? top[0] : null;
}

/**
 * The one contact whose first name or nickname is a word of [text] ("Ines's birthday" → Ines);
 * null when none or several are. For an argument that was not a date but holds a person.
 */
export function contactNamedIn(text: string, list: ContactMatch[]): ContactMatch | null {
  const words = norm(text.replace(/['\u2019]s\b/gi, '')).split(' ');
  const hits = list.filter((c) => {
    const first = norm(c.name).split(' ')[0];
    const nick = norm(c.nickname ?? '');
    return (first.length >= 2 && words.includes(first)) || (!!nick && words.includes(nick));
  });
  return hits.length === 1 ? hits[0] : null;
}

/**
 * The contacts that match [said] equally well and best: one is the answer, several are a
 * question to the user ("Which Sam: Sam Lee or Sam Okafor?"), none is not found.
 */
export function topContacts(said: string, list: ContactMatch[]): ContactMatch[] {
  const wants = aliases(said);
  const score = (c: ContactMatch) => {
    const full = norm(c.name);
    const nick = norm(c.nickname ?? '');
    const first = full.split(' ')[0];
    if (wants.includes(full) || (nick && wants.includes(nick))) return 3;
    if (wants.includes(first)) return 2;
    if (wants.some((w) => w.length >= 3 && full.startsWith(w))) return 1;
    return 0;
  };
  let best: ContactMatch[] = [];
  let bestScore = 0;
  for (const c of list) {
    const s = score(c);
    if (s > bestScore) [best, bestScore] = [[c], s];
    else if (s === bestScore && s > 0) best.push(c);
  }
  return best;
}

const nameWords = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/**
 * Whether [said] is a name of [c] in whole words, in any script: not only the start of one, as
 * [topContacts] also takes ("her" finds Herbert).
 */
export function hasName(said: string, c: ContactMatch): boolean {
  const wants = nameWords(said);
  if (!wants.length) return false;
  const all = [...nameWords(c.name), ...nameWords(c.nickname ?? '')];
  return (
    wants.every((w) => all.includes(w)) ||
    // "Mother" for a contact saved as Mum.
    aliases(said).some((a) => !!a && all.includes(a))
  );
}

async function api() {
  return import('expo-contacts');
}

/** Contacts permission, asked once in context. */
export async function contactsAllowed(ask = true): Promise<boolean> {
  if (!isOn('contacts', 'read')) return false;
  const Contacts = await api();
  if ((await Contacts.getPermissionsAsync()).status === 'granted') return true;
  return (
    ask && whileAsking(async () => (await Contacts.requestPermissionsAsync()).status === 'granted')
  );
}

export async function findContact(said: string): Promise<ContactMatch | null> {
  const top = await findContacts(said);
  return top.length === 1 ? top[0] : null;
}

/**
 * The name of the one contact in [list] a number or an address [said] belongs to, else [said]: a
 * card for a number says whose it is ("To: 07700 900789" had no name after that contact's number
 * was read out; Pixel 5, 22 Dec, F2b). Nobody's, or shared by several people: as said.
 */
export function ownerName(said: string, list: ContactMatch[]): string {
  const own = said.trim();
  const mail = own.toLowerCase();
  const names = new Set(
    list
      .filter(
        (c) =>
          c.phones.some((p) => sameNumber(p, own)) ||
          c.emails.some((e) => e.trim().toLowerCase() === mail),
      )
      .map((c) => c.name.trim())
      .filter(Boolean),
  );
  return names.size === 1 ? [...names][0] : own;
}

/** [ownerName] from the phone's contacts; never asks for the permission. */
async function nameOfOwner(said: string): Promise<string> {
  try {
    if (!(await contactsAllowed(false))) return said;
    const Contacts = await api();
    const rows = await Contacts.Contact.getAllDetails([
      Contacts.ContactField.FULL_NAME,
      Contacts.ContactField.PHONES,
      Contacts.ContactField.EMAILS,
    ] as const);
    return ownerName(
      said,
      rows.map((c) => ({
        name: c.fullName ?? '',
        phones: (c.phones ?? []).map((x) => String(x.number ?? '')),
        emails: (c.emails ?? []).map((x) => String(x.address ?? '')),
      })),
    );
  } catch {
    return said;
  }
}

/**
 * Every contact that matches [said] equally well (several: ask which); none: not found. A number
 * or an address is itself, with the name of the contact it belongs to.
 */
export async function findContacts(said: string): Promise<ContactMatch[]> {
  const own = said.trim();
  if (/^\+?[\d ()-]{6,}$/.test(own))
    return [{ name: await nameOfOwner(own), phones: [own.replace(/[^\d+]/g, '')], emails: [] }];
  if (/^\S+@\S+\.\S+$/.test(own))
    return [{ name: await nameOfOwner(own), phones: [], emails: [own] }];
  if (!(await contactsAllowed())) return [];
  const Contacts = await api();
  const fields = [
    Contacts.ContactField.FULL_NAME,
    Contacts.ContactField.NICKNAME,
    Contacts.ContactField.PHONES,
    Contacts.ContactField.EMAILS,
  ] as const;
  const first = aliases(said)[0];
  // Ask the system to filter by name; for "Mum" etc. scan everything (names vary).
  const rows = await Contacts.Contact.getAllDetails(
    fields,
    aliases(said).length > 1 ? {} : { name: first },
  );
  const list: ContactMatch[] = rows.map((c) => ({
    name: (c.fullName ?? '').trim(),
    nickname: c.nickname ?? null,
    phones: (c.phones ?? []).map((x) => String(x.number ?? '')).filter(Boolean),
    emails: (c.emails ?? []).map((x) => String(x.address ?? '')).filter(Boolean),
  }));
  return topContacts(said, list);
}

type HomeRow = {
  fullName?: string | null;
  addresses?: Partial<
    Record<'street' | 'postcode' | 'city' | 'region' | 'country', string | null>
  >[];
};

/**
 * The contact of [rows] a request names in full, with the address saved for them ('' for none). A
 * first name alone is not enough: another surname in the request is another person.
 */
export function homeOfNamed(
  request: string,
  rows: HomeRow[],
): { name: string; address: string } | null {
  const words = (s: string) => (s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).join(' ');
  const said = words(request);
  const hit = rows.find((c) => {
    const n = words(c.fullName ?? '');
    if (n.includes(' ')) return ` ${said} `.includes(` ${n} `);
    // Written with no space between the names (Japanese, Chinese).
    return (
      n.length > 2 &&
      /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(n) &&
      said.includes(n)
    );
  });
  if (!hit) return null;
  const lines = (hit.addresses ?? []).map((a) =>
    [a.street, a.postcode, a.city, a.region, a.country]
      .map((x) => (x ?? '').trim())
      .filter(Boolean)
      .join(', '),
  );
  return { name: (hit.fullName ?? '').trim(), address: lines.filter(Boolean).join('\n') };
}

/**
 * Where someone the person knows lives is read from the phone's contacts, never the web. Null when
 * no contact is named or contacts can't be read; never asks for the permission.
 */
export async function contactHome(
  request: string,
): Promise<{ name: string; address: string } | null> {
  try {
    if (!(await contactsAllowed(false))) return null;
    const Contacts = await api();
    return homeOfNamed(
      request,
      await Contacts.Contact.getAllDetails([
        Contacts.ContactField.FULL_NAME,
        Contacts.ContactField.ADDRESSES,
      ] as const),
    );
  } catch {
    return null;
  }
}

/** Names for splitting "text Sam Taylor I'm late" (empty without permission; never asks). */
export async function contactNameList(): Promise<string[]> {
  try {
    if (!(await contactsAllowed(false))) return [];
    const Contacts = await api();
    const rows = await Contacts.Contact.getAllDetails([Contacts.ContactField.FULL_NAME] as const);
    return rows.map((c) => (c.fullName ?? '').trim()).filter(Boolean);
  } catch {
    return [];
  }
}
