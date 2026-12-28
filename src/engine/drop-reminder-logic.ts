/**
 * A request to get rid of a reminder already on the list, found in any language and any wording.
 *
 * The sorter sent such requests almost anywhere, as it did a fact to forget (forget-fact-logic.ts):
 * "stop reminding me to …" to a new reminder, a routine or an answer in words. Sent to the list,
 * a cancel was filled as a change with the whole request as the new title (phone, 27 Dec). On the
 * dropreminder bench 2 of 21 went as asked, and 5 gave the reminder the request for a title.
 *
 * So the anchor is the list itself, read in code: a request that shares the words of a reminder on
 * it (factsNamed: any script, no word list) is about that one. Whether it is to go, and is not
 * done, moved, asked about or a new one, is asked of the model once, as a letter with the
 * reminder beside the message (as a yes or no, "done, tick it off" was a yes). Only its A goes to
 * the list's delete (reminders-tool.ts), whose card says exactly what would go before anything
 * does. Held-out half of the bench: 4 of 22 went as asked before, 22 after.
 *
 * Cost: one short pass for a request that names a reminder on the list, two more for one to go
 * (the at-risk checks); none for any other.
 * Pure; the model call is decide.ts's. Tested in __tests__/drop-reminder-test.ts;
 * bench/llm/dropreminder.ts runs it end to end.
 */
const dropCase = (title: string, message: string) =>
  `Reminder: ${JSON.stringify(title)}\nMessage: ${JSON.stringify(message)}\nLetter:`;

/** Worked cases, made up: a cancel in several wordings, and what only names the reminder. */
const WORKED: [string, string, 'A' | 'B' | 'C' | 'D'][] = [
  ['Walk the dog', 'Cancel the reminder to walk the dog', 'A'],
  ['Walk the dog', 'The dog has had its walk', 'B'],
  ['Descale the kettle', 'You needn’t remind me about the kettle any longer', 'A'],
  ['Descale the kettle', 'Remind me about the kettle on Sunday instead', 'C'],
  ['Blumen gießen', 'Hör auf mit der Erinnerung ans Blumengießen', 'A'],
  ['Blumen gießen', 'Wann muss ich die Blumen gießen?', 'D'],
  ['Llamar al banco', 'Ya llamé al banco, ponlo como completado', 'B'],
  ['Llamar al banco', 'Quita el aviso de llamar al banco', 'A'],
  ['Llamar al banco', 'Recuérdame llamar al banco para cancelar la tarjeta', 'D'],
  ['Prendre mes vitamines', 'Ne me rappelle plus de prendre mes vitamines', 'A'],
  ['Pay the rent', 'Put a tick next to the rent, it went out today', 'B'],
  ['Pay the rent', 'Cancel the payment for the rent at my bank', 'D'],
  ['Pay the rent', 'Change the rent reminder to say pay the landlord', 'C'],
  ['薬を飲む', '薬のリマインダーはもういいよ', 'A'],
  ['薬を飲む', '薬はもう飲んだよ', 'B'],
  ['Innaffiare i fiori', 'Basta con il promemoria dei fiori', 'A'],
  ['Innaffiare i fiori', 'Oggi niente fiori, ricordamelo domani', 'C'],
  ['Podlać kwiaty', 'Skasuj to przypomnienie o kwiatach', 'A'],
  ['Tandarts bellen', 'Bel de tandarts', 'D'],
];

export const DROP_REMINDER_SYSTEM =
  'You read one message sent to a phone assistant, in any language, and a reminder that is ' +
  'already on that person’s list. What does the message want of that reminder? One letter.\n' +
  'A: it is to go: cancelled, deleted, removed, switched off, or no more reminding of it\n' +
  'B: the thing has been done: ticked off, marked as done or finished\n' +
  'C: it stays, with another time, day or wording, or skipped this once\n' +
  'D: anything else: a question about it, a new reminder, the thing itself to be done now, or ' +
  'something else to cancel (an alarm, an appointment, a payment, a message)\n\n' +
  WORKED.map(([title, message, said]) => `${dropCase(title, message)} ${said}`).join('\n\n');

export const DROP_REMINDER_TOKENS = 2;

export const dropReminderPrompt = (request: string, title: string) =>
  dropCase(title.slice(0, 200), request.slice(0, 300));

/** True only for a clear A. */
export const parseDropReminder = (reply: string): boolean =>
  /^[\s"'`*([]*A(?![a-z])/i.test(reply.normalize('NFKC'));
