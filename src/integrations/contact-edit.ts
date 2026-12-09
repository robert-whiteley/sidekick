/**
 * "Change Sam's number to 07700 900456", "delete Old Dentist from my contacts": the contact is
 * found in the phone's contacts and a card states exactly what changes, or which contact goes
 * (contact-edit-logic.ts). Nothing is written until the card's button is tapped; the button
 * works after a short delay and the card expires (notices.ts). Never from a routine.
 *
 * Needs the phone's permission to change contacts, asked in place the first time
 * (access.ts `contactsWrite`; the request then carries on by itself). The change is made in the
 * phone's own contacts and nothing is sent anywhere by Sidekick.
 */
import { friendlyMessage } from '@/engine/friendly-error';
import { Platform } from 'react-native';
import { needAccess, accessState } from '@/engine/access';
import { record } from '@/engine/activity';
import { continueAfter } from '@/engine/continue-request';
import { notices } from '@/engine/notices';
import { getSettings } from '@/engine/settings';
import {
  changeCard,
  changedLine,
  type ContactAsk,
  type ContactNow,
  contactChanges,
  contactSummary,
  deleteCard,
  type FieldChange,
  parseBirthday,
  pickContact,
  saveCard,
  whichOne,
} from './contact-edit-logic';
import { contactLink, markGone } from './open-item';
import { isOn } from './prefs';
import type { PlannedAction } from './types';

// Loaded on use (native modules), with require so tests can stand in for them.
/* eslint-disable @typescript-eslint/no-require-imports */
const api = () => require('expo-contacts') as typeof import('expo-contacts');
const sources = () => require('@/memory/sources') as typeof import('@/memory/sources');
/* eslint-enable @typescript-eslint/no-require-imports */

const say = (text: string): Extract<PlannedAction, { kind: 'reply' }> => ({ kind: 'reply', text });

/** The contacts whose name has [said], with what the card needs. */
async function candidates(said: string): Promise<ContactNow[]> {
  const Contacts = api();
  const F = Contacts.ContactField;
  const fields = [F.FULL_NAME, F.NICKNAME, F.PHONES, F.EMAILS, F.COMPANY] as const;
  // The system filters by the first word; the rest is matched here.
  const first = said.trim().split(/\s+/)[0] ?? '';
  const rows = await Contacts.Contact.getAllDetails(fields, first ? { name: first } : {});
  return rows.map((c) => ({
    id: c.id,
    name: (c.fullName ?? '').trim(),
    nickname: c.nickname ?? null,
    phones: (c.phones ?? []).map((x) => String(x.number ?? '')).filter(Boolean),
    emails: (c.emails ?? []).map((x) => String(x.address ?? '')).filter(Boolean),
    company: c.company ?? null,
  }));
}

/** The one contact meant, or what to say instead (off, permission, none, several). */
async function find(said: string, what: string): Promise<ContactNow | PlannedAction> {
  if (!isOn('contacts', 'write'))
    return say('Changing contacts is off in Settings → Connections → Contacts.');
  if (!said.trim()) return say('Which contact? Say the name.');
  if ((await accessState('contactsWrite')) !== 'allowed') return needAccess('contactsWrite', what);
  let list: ContactNow[];
  try {
    list = await candidates(said);
  } catch {
    return say("I couldn't read your contacts.");
  }
  const p = pickContact(said, list);
  if (p.kind === 'none') return say(`I can't find "${said.trim()}" in your contacts.`);
  if (p.kind === 'many') return say(whichOne(said.trim(), p.names));
  return p.contact;
}

async function applyChanges(c: ContactNow, changes: FieldChange[]): Promise<void> {
  const Contacts = api();
  const contact = new Contacts.Contact(c.id);
  for (const ch of changes) {
    switch (ch.field) {
      case 'name': {
        const [first, ...rest] = ch.to.split(/\s+/);
        await contact.patch({ givenName: first, familyName: rest.join(' ') || null });
        break;
      }
      case 'phone': {
        const old = ch.from ? (await contact.getPhones())[0] : undefined;
        if (old) await contact.updatePhone({ ...old, number: ch.to });
        else await contact.addPhone({ label: 'mobile', number: ch.to });
        break;
      }
      case 'email': {
        const old = ch.from ? (await contact.getEmails())[0] : undefined;
        if (old) await contact.updateEmail({ ...old, address: ch.to });
        else await contact.addEmail({ label: 'home', address: ch.to });
        break;
      }
      case 'company':
        await contact.setCompany(ch.to);
        break;
      case 'address':
        await contact.addAddress({ label: 'home', street: ch.to });
        break;
      case 'birthday': {
        const bd = parseBirthday(ch.to);
        if (!bd) break;
        if (Platform.OS === 'ios') {
          await contact.setBirthday({ ...bd, year: bd.year });
          break;
        }
        // Android keeps it as a dated entry labelled birthday: that one is replaced.
        const old = (await contact.getDates()).find((d) => /birthday/i.test(d.label ?? ''));
        if (old) await contact.updateDate({ ...old, date: bd });
        else await contact.addDate({ label: 'birthday', date: bd });
        break;
      }
    }
  }
}

/** The read-only copy of contacts in memory (when that source is on) follows the change. */
async function refreshCopy() {
  if (!getSettings().sourceContacts) return;
  try {
    await sources().syncNow('contacts');
  } catch {
    // The next sync picks it up.
  }
}

const reason = (e: unknown) => friendlyMessage(e);

/** The card for a change to one contact; see the file comment. */
export async function planChangeContact(said: string, ask: ContactAsk): Promise<PlannedAction> {
  const c = await find(said, 'change your contacts');
  if ('kind' in c) return c;
  if (ask.birthday?.trim() && !parseBirthday(ask.birthday))
    return say('Say the birthday as a day and month, like 12 March.');
  const changes = contactChanges(c, ask);
  if (!changes.length)
    return {
      ...say(
        ask.phone || ask.email || ask.newName || ask.company || ask.address || ask.birthday
          ? `${c.name} already has that in your contacts.`
          : `What should change for ${c.name}: the number, the email, the name, the company, the address or the birthday?`,
      ),
      links: [contactLink(c.id, c.name)],
    };
  const card = changeCard(c, changes);
  const shownName = changes.find((x) => x.field === 'name')?.to ?? c.name;
  continueAfter({
    key: 'contact-change',
    text: card.card,
    label: card.button,
    approval: true,
    noRerun: true,
    run: async () => {
      let text: string;
      let ok = true;
      try {
        await applyChanges(c, changes);
        text = changedLine(c, changes);
      } catch (e) {
        ok = false;
        text = `${c.name} was not changed. ${reason(e)}`;
      }
      record({
        tool: 'change_contact',
        kind: 'contact',
        app: 'Contacts',
        item: shownName,
        open: `contact:${c.id}`,
        status: ok ? 'done' : 'failed',
        note: text,
        by: 'sidekick',
      });
      notices.post({
        key: `contact-changed:${Date.now()}`,
        kind: 'info',
        text: `${text} Tap to open.`,
        open: `contact:${c.id}`,
      });
      if (ok) void refreshCopy();
      return true;
    },
  });
  return { ...say(card.say), links: [contactLink(c.id, c.name)] };
}

/** The card for deleting one contact. */
export async function planDeleteContact(said: string): Promise<PlannedAction> {
  const c = await find(said, 'delete a contact');
  if ('kind' in c) return c;
  const card = deleteCard(c);
  continueAfter({
    key: 'contact-delete',
    text: card.card,
    label: card.button,
    approval: true,
    noRerun: true,
    byVoice: true,
    run: async () => {
      let text: string;
      let ok = true;
      try {
        const Contacts = api();
        await new Contacts.Contact(c.id).delete();
        markGone([`contact:${c.id}`]);
        text = `Deleted 1 contact: ${contactSummary(c)}.`;
      } catch (e) {
        ok = false;
        text = `${c.name} was not deleted. ${reason(e)}`;
      }
      record({
        tool: 'delete_contact',
        kind: 'contact',
        app: 'Contacts',
        item: c.name,
        open: null,
        status: ok ? 'done' : 'failed',
        note: text,
        by: 'sidekick',
      });
      notices.post({ key: `contact-deleted:${Date.now()}`, kind: 'info', text });
      if (ok) void refreshCopy();
      return true;
    },
  });
  return { ...say(card.say), links: [contactLink(c.id, c.name)] };
}

/**
 * "Add contact Zed 01632 960001" when the phone's new-contact screen couldn't open: a card saves
 * the contact straight into the phone's contacts after the tap. [lead] says what happened first.
 */
export async function planSaveContact(
  name: string,
  phone: string,
  email: string,
  lead: string,
): Promise<PlannedAction> {
  const shown: ContactNow = {
    id: '',
    name: name.trim(),
    phones: phone.trim() ? [phone.trim()] : [],
    emails: email.trim() ? [email.trim()] : [],
    company: null,
  };
  if (!isOn('contacts', 'write'))
    return say(`${lead}, and saving contacts is off in Settings → Connections → Contacts.`);
  if ((await accessState('contactsWrite')) !== 'allowed')
    return needAccess('contactsWrite', `save ${shown.name} in your contacts`);
  const card = saveCard(shown);
  continueAfter({
    key: 'contact-save',
    text: card.card,
    label: card.button,
    approval: true,
    noRerun: true,
    run: async () => {
      let text: string;
      let id: string | null = null;
      try {
        const [first, ...rest] = shown.name.split(/\s+/);
        const made = await api().Contact.create({
          givenName: first,
          familyName: rest.join(' ') || undefined,
          phones: shown.phones.map((number) => ({ label: 'mobile', number })),
          emails: shown.emails.map((address) => ({ label: 'home', address })),
        });
        id = made.id;
        text = `Saved ${contactSummary(shown)} in your contacts.`;
      } catch (e) {
        text = `${shown.name} was not saved. ${reason(e)}`;
      }
      record({
        tool: 'add_contact',
        kind: 'contact',
        app: 'Contacts',
        item: shown.name,
        open: id ? `contact:${id}` : null,
        status: id ? 'done' : 'failed',
        note: text,
        by: 'sidekick',
      });
      notices.post({
        key: `contact-saved:${Date.now()}`,
        kind: 'info',
        text: id ? `${text} Tap to open.` : text,
        open: id ? `contact:${id}` : undefined,
      });
      if (id) void refreshCopy();
      return true;
    },
  });
  return say(`${lead}, so tap Save on the card to add ${shown.name} directly.`);
}
