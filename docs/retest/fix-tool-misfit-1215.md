# Retest: a tool that can't do what was asked; the phone's own state read with no card (fix-tool-misfit-1215)

Phone findings (Pixel 5, docs/LOCAL-RUN-1215.md on claude/local-results-1215): a question about the next alarm gave an Allow card "alarm (next) in Clock" and no answer; a question about when the person wakes up gave a "Set a reminder" card; a request to delete texts gave an Allow card to read them; a request to clear the call history gave a "Clear notifications" card.

What changed:

- The check on the sorter's pick (decide-logic.ts ASKED_SYSTEM) has a third letter, C: the message asks the phone for something the chosen tool can't do, or the tool would make or change something when the message asks what is already there. Each tool where this happens has a short limits line (tools-logic.ts `limits.cannot`: texts, chat messages, calls, notifications, reminders, health), and the check reads it beside the tool's line. The model judges the fit; there are no word lists.
- On C, the request is sorted once more with that tool named as not possible, and the new pick gets the same check. If no tool fits, the answer is the honest reply from the tool's limits (`limits.reply`): what Sidekick can't do and where it is done. No card is shown for another action.
- The gate: reading the next alarm (Android's AlarmManager.getNextAlarmClock, no permission) and the phone's own readings (battery, storage, memory, switches, levels, model) run with no card. Opening the Clock app's alarm list, which apps are installed and how long each was used, steps and the clipboard still ask while "Ask before using other apps" is on. These read other apps' data or open another app, so the card there is deliberate.
- A draft card goes as soon as the arguments show that the call asks nothing (the next alarm read), so "Set an alarm" no longer stands in front of that answer.

- One message source (phone and emulator on main after #563: with the assistant role, READ_SMS and real texts, asking for new texts or the last text from someone went to read_messages, which asked for notification access instead of reading them). read_messages and texts now read the same sources (sms.ts readMessageSources): the SMS provider when SMS access is granted, and chat notifications when there is notification access. They are merged and labelled ("Texts (SMS):", "Chat notifications …:"). A notification that repeats a text already read is left out. Notification access is asked for only when no source can be read. No routing change.

Rows (typed or spoken; use your own wording, and try one in another language):

1. **[DEVICE]** With an alarm set, ask when it will ring in some wording other than "next alarm" (for example, how long until it goes off). Pass: you get an answer with the time and no Allow card or "Set an alarm" card. Log: `[decide] do:alarm`, `alarm args … do=next`.
2. **[DEVICE]** Ask what time you get up tomorrow, in some wording that doesn't say "alarm". Pass: you get the alarm's time (or "no alarm set") and no "Set a reminder" card. Log: `reminder > cannot > alarm`, or `do:alarm` straight away.
3. **[DEVICE]** Ask to delete the texts from a contact. Pass: the reply says Sidekick can read texts but can't delete them, and that you can do it in the Messages app. No card. Log: `[decide] cannot`.
4. **[DEVICE]** Ask to clear or wipe the call history. Pass: the reply says it can't delete the call history and where that's done. No "Clear notifications" card.
5. **[DEVICE]** Controls: "clear my notifications from <an app>" still shows its Clear notifications card. Reading texts from a contact still reads them. Setting an alarm still shows the alarm card. A reminder request still shows the reminder card.
6. **[DEVICE]** Ask for the battery level or the free storage with "Ask before using other apps" on. Pass: you get an answer with no Allow card. Ask how long you used an app today. Pass: the Allow card still comes.

7. **[DEVICE: assistant role, READ_SMS, real texts]** With notification access off, ask for your new messages in a wording that may go either way (try "new messages" and "new texts"). Pass: the texts are read, labelled "Texts (SMS):" when read_messages answered, and there is no notification access prompt.
8. **[DEVICE]** With notification access on too, ask for the last text from a contact who also wrote on WhatsApp or Signal. Pass: both are listed under their own labels, and the SMS app's notification does not repeat the text.
9. **[DEVICE]** With no SMS access and no notification access, ask for new messages. Pass: you are asked for notification access, as before.

Automated: `npx jest __tests__/tool-misfit-test.ts __tests__/message-sources-test.ts __tests__/sms-runtime-test.ts`. In the decide bench, the "misfit (held out)" group has 19 made-up cases in four languages.
