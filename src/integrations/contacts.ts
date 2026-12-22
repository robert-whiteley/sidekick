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
  return s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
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
