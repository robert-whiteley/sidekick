/**
 * Changing and deleting a contact (contact-edit.ts): which contact is meant, what exactly
 * changes, and the words of the confirmation card. Nothing is changed until the card's button
 * is tapped; the card states each field's value before and after, or the contact that goes.
 * Pure; tested in __tests__/contact-edit-test.ts.
 */

export type ContactNow = {
  id: string;
  name: string;
  nickname?: string | null;
  phones: string[];
  emails: string[];
  company: string | null;
};

/** What the model read from the request (tools.ts): only the fields that were said. */
export type ContactAsk = {
  phone?: string;
  email?: string;
  newName?: string;
  company?: string;
  /** A postal address, as said: kept as one line in the contact. */
  address?: string;
  /** A birthday, as said ("12 March", "3 May 1990"). */
  birthday?: string;
};

export type Birthday = { day: number; month: number; year?: number };

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

/** "12 March", "March 12th", "3 May 1990", "12/03" is not read (day or month first is unclear). */
export function parseBirthday(said: string): Birthday | null {
  const s = said.toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1');
  const name = '(' + MONTHS.map((m) => m.slice(0, 3) + `(?:${m.slice(3)}|t)?`).join('|') + ')';
  const dm = new RegExp(`\\b(\\d{1,2})(?:\\s+of)?\\s+${name}\\b(?:,?\\s+(\\d{4}))?`).exec(s);
  const md = new RegExp(`\\b${name}\\s+(\\d{1,2})\\b(?:,?\\s+(\\d{4}))?`).exec(s);
  const day = dm ? +dm[1] : md ? +md[2] : 0;
  const mon = dm ? dm[2] : md ? md[1] : '';
  const year = dm ? dm[3] : md ? md[3] : undefined;
  const month = MONTHS.findIndex((m) => m.startsWith(mon.slice(0, 3))) + 1;
  if (!mon || !month || day < 1 || day > new Date(2024, month, 0).getDate()) return null;
  return { day, month, ...(year ? { year: +year } : {}) };
}

export const birthdayText = (b: Birthday): string =>
  `${b.day} ${MONTHS[b.month - 1].replace(/^./, (c) => c.toUpperCase())}${b.year ? ` ${b.year}` : ''}`;

export type FieldChange = {
  field: 'name' | 'phone' | 'email' | 'company' | 'address' | 'birthday';
  from: string | null;
  to: string;
  /** Added next to what is there (several numbers or addresses already) instead of replacing. */
  add: boolean;
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
const digits = (s: string) => s.replace(/[^\d+]/g, '');

export type Picked =
  { kind: 'one'; contact: ContactNow } | { kind: 'many'; names: string[] } | { kind: 'none' };

/**
 * The contact a name means: the one whose full name or nickname is exactly that, else the one
 * whose name has every word of it. Several: none is chosen (the reply asks which).
 */
export function pickContact(said: string, list: ContactNow[]): Picked {
  const want = norm(said);
  if (!want) return { kind: 'none' };
  const exact = list.filter((c) => norm(c.name) === want || norm(c.nickname ?? '') === want);
  const words = want.split(' ');
  const partial = list.filter((c) => {
    const have = norm(c.name).split(' ');
    return words.every((w) => have.includes(w));
  });
  const found = exact.length ? exact : partial;
  if (found.length === 1) return { kind: 'one', contact: found[0] };
  if (!found.length) return { kind: 'none' };
  return { kind: 'many', names: found.map((c) => c.name) };
}

/** What would change: only fields that were said and differ from what the contact has. */
export function contactChanges(c: ContactNow, ask: ContactAsk): FieldChange[] {
  const out: FieldChange[] = [];
  const name = ask.newName?.trim();
  if (name && norm(name) !== norm(c.name))
    out.push({ field: 'name', from: c.name, to: name, add: false });
  const phone = ask.phone?.trim();
  if (phone && !c.phones.some((p) => digits(p) === digits(phone)))
    out.push({
      field: 'phone',
      from: c.phones.length === 1 ? c.phones[0] : null,
      to: phone,
      add: c.phones.length > 1,
    });
  const email = ask.email?.trim();
  if (email && !c.emails.some((e) => e.toLowerCase() === email.toLowerCase()))
    out.push({
      field: 'email',
      from: c.emails.length === 1 ? c.emails[0] : null,
      to: email,
      add: c.emails.length > 1,
    });
  const company = ask.company?.trim();
  if (company && norm(company) !== norm(c.company ?? ''))
    out.push({ field: 'company', from: c.company || null, to: company, add: false });
  const address = ask.address?.trim();
  if (address) out.push({ field: 'address', from: null, to: address, add: true });
  const bd = ask.birthday ? parseBirthday(ask.birthday) : null;
  if (bd) out.push({ field: 'birthday', from: null, to: birthdayText(bd), add: false });
  return out;
}

const FIELD: Record<FieldChange['field'], string> = {
  name: 'Name',
  phone: 'Phone',
  email: 'Email',
  company: 'Company',
  address: 'Address',
  birthday: 'Birthday',
};

/** "Phone: 07700 900123 → 07700 900456", or "Email: add <address> (the 2 already there stay)". */
export function changeLine(ch: FieldChange, kept = 0): string {
  if (ch.field === 'address') return `Address: add ${ch.to} (any address already there stays)`;
  if (ch.field === 'birthday') return `Birthday: ${ch.to} (replaces a birthday already there)`;
  if (ch.from) return `${FIELD[ch.field]}: ${ch.from} → ${ch.to}`;
  return `${FIELD[ch.field]}: add ${ch.to}${ch.add && kept ? ` (the ${kept} already there stay)` : ''}`;
}

const keptOf = (c: ContactNow, ch: FieldChange) =>
  ch.field === 'phone' ? c.phones.length : ch.field === 'email' ? c.emails.length : 0;

/** The card and the reply for a change. */
export function changeCard(
  c: ContactNow,
  changes: FieldChange[],
): { card: string; button: string; say: string } {
  const lines = changes.map((ch) => changeLine(ch, keptOf(c, ch)));
  return {
    card: `Change ${c.name} in your contacts?\n${lines.map((l) => `• ${l}`).join('\n')}\nNothing else about the contact changes.`,
    button: 'Change',
    say: `Here is what would change for ${c.name}: ${lines.join('; ')}. Tap Change on the card to do it.`,
  };
}

/** "Changed Sam Taylor in your contacts: Phone: … → …." */
export function changedLine(c: ContactNow, changes: FieldChange[]): string {
  return `Changed ${c.name} in your contacts: ${changes.map((ch) => changeLine(ch, keptOf(c, ch))).join('; ')}.`;
}

/** What the contact holds, so the delete card says exactly which one goes. */
export function contactSummary(c: ContactNow): string {
  const parts = [...c.phones, ...c.emails, c.company ?? ''].filter(Boolean);
  return parts.length ? `${c.name} (${parts.join(', ')})` : c.name;
}

/** A new contact as asked: only what was said (empty strings and null for the rest). */
export type NewContact = {
  name: string;
  phone: string;
  email: string;
  address: string;
  birthday: Birthday | null;
};

/** "Mia (07700 900123, 12 March)": the name and every detail that will be saved. */
export function newContactSummary(n: NewContact): string {
  const parts = [n.phone, n.email, n.address, n.birthday ? birthdayText(n.birthday) : '']
    .map((x) => x.trim())
    .filter(Boolean);
  return parts.length ? `${n.name} (${parts.join(', ')})` : n.name;
}

/** The card for saving a new contact straight into the phone's contacts. */
export function saveCard(n: NewContact): { card: string; button: string; say: string } {
  const what = newContactSummary(n);
  return {
    card: `Add ${what} to your contacts? It is saved in your phone's contacts and the account they sync with.`,
    button: 'Save',
    say: `Tap Save on the card to add ${what} to your contacts.`,
  };
}

export function deleteCard(c: ContactNow): { card: string; button: string; say: string } {
  return {
    card: `Delete 1 contact: ${contactSummary(c)}? It is removed from your phone's contacts and from the account they sync with. Sidekick can't bring it back.`,
    button: 'Delete',
    say: `This would delete ${contactSummary(c)} from your contacts. Tap Delete on the card to do it.`,
  };
}

/** Asked which of several contacts is meant. */
export function whichOne(said: string, names: string[]): string {
  const shown = names.slice(0, 6);
  const more = names.length - shown.length;
  return `There are ${names.length} contacts that match "${said}": ${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''}. Say the full name.`;
}
