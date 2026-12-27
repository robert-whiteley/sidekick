/**
 * Actions Sidekick can take in other apps. Anything that sends something to another person
 * (message, email, call) or changes the calendar is a Draft first: the chat shows it as a card
 * (Send / Edit / Cancel / Open in app) and nothing leaves the phone until the user taps Send or
 * says "send it". See docs/decisions/0008-integrations.md.
 */

import type { ShareItem } from './share-logic';
import type { ResultCard } from '@/engine/cards';

export type DraftKind = 'message' | 'email' | 'event' | 'call' | 'lens';

/** Where a message goes. 'auto' = the app the person was last messaged in, else SMS. */
export type MessageApp = 'whatsapp' | 'sms' | 'telegram' | 'signal' | 'auto';

export type DraftStatus = 'draft' | 'queued' | 'sent' | 'failed' | 'cancelled';

export type MessageFields = {
  /** Name as said ("Sam"); `to` is the resolved number, if any. */
  name: string;
  to: string | null;
  text: string;
  app: MessageApp;
  /** Set when replying: the notification this answers (sent via its reply action). */
  replyKey?: string;
  /** Photos and files that go with it (share-logic.ts): never counted down or read back. */
  attachments?: ShareItem[];
};

export type EmailFields = {
  name: string;
  to: string | null;
  subject: string;
  body: string;
  /** Photos and files that go with it (share-logic.ts). */
  attachments?: ShareItem[];
};

export type EventRepeat = 'daily' | 'weekly' | 'monthly' | 'yearly';

export type EventFields = {
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  location: string;
  /** It repeats from its first day (daily, weekly on that weekday, monthly on that date, yearly). */
  repeat?: EventRepeat | null;
  /** A reminder this many minutes before it starts. */
  remind?: number | null;
  /** The calendar asked for, by name; left out for the main one. */
  calendar?: string;
  /** People to invite: each is named with the address the invitation goes to. */
  invite?: { name: string; email: string }[];
  /** Editing an existing event instead of adding one. */
  eventId?: string;
  /** Editing without a new time (renamed, or a new place): the title it had, for the card. */
  was?: string;
};

export type CallFields = { name: string; to: string | null };

/** A photo to hand to Google Lens (a reverse image search); it leaves the phone only on the tap. */
export type LensFields = { photo: string };

export type DraftFieldsByKind = {
  message: MessageFields;
  email: EmailFields;
  event: EventFields;
  call: CallFields;
  lens: LensFields;
};

export type Draft<K extends DraftKind = DraftKind> = {
  [P in K]: {
    id: string;
    kind: P;
    /** One line for the card header, e.g. "Message to Sam (WhatsApp)". */
    title: string;
    fields: DraftFieldsByKind[P];
    /** Registry id of the integration that runs it (see registry.ts). */
    integration: string;
    status: DraftStatus;
    /** Short reason when failed or queued ("Waiting for internet"). */
    note?: string;
    /** Done: the item it made or changed, opened in its own app from the card (open-item.ts). */
    link?: ItemLink;
    at: number;
    /** Sends by itself at this time unless cancelled (the countdown setting). */
    sendAt?: number;
    /** Scheduled send ("text Sam at 6pm …"): kept in the outbox and sent at this time. */
    scheduledAt?: number;
    /**
     * It was waiting to send when a backup was made and came back with it: a draft that only the
     * person's own tap on its card sends, never a timer, the network or "send it".
     */
    held?: boolean;
  };
}[K];

/**
 * A button under a reply or on a finished card that opens the item in its own app (the event in
 * the calendar, the contact, the Clock's alarms): open-item.ts.
 */
export type ItemLink = { label: string; open: string };

/** What the chat should do with a request. */
export type PlannedAction =
  /** Show a card and wait for Send. */
  | {
      kind: 'draft';
      draft: Draft;
      /** Said before the card, which then only waits for a tap: no countdown, no read-back. */
      again?: string;
    }
  /** Already done (alarm set, music paused) or an answer (what's playing): say this. */
  | {
      kind: 'reply';
      text: string;
      /**
       * Set by a handler that acts at once: true, the action was carried out; false, it was
       * not (the text says why). Left out for an answer, a question back or a permission to
       * allow first. The record of what Sidekick did is written from it (activity-logic.ts).
       */
      done?: boolean;
      readBackId?: string;
      /** Search words for the "Search the web" link: the in-app browser on that search. */
      browserQuery?: string;
      /**
       * The person asked to search the web: the in-app browser opens on [browserQuery] at once
       * (they see and drive it; features/browser). Otherwise it opens on the link's tap.
       */
      openBrowser?: boolean;
      /** The items the reply is about, each opened in its own app on tap. */
      links?: ItemLink[];
      /** A picture made for the reply (a chart), shown with it in the chat: its file's path. */
      picture?: string;
      /** The reply as a typed card the chat draws (engine/cards.ts); the text stays its words. */
      card?: ResultCard;
    };
