# Retest: no empty answer from a tool (15 Dec 2026)

Phone FAIL: a general question about the calendar (how many days a certain kind of year has) was sent to the date tool with `ask=leap_year` and no year or date, and the chat showed an empty reply (`[ask] text 0 ms`).

## What changed

- The date tool states what each `ask` works from (a date, a year, days or months). A call with an unsupported `ask`, or none of its arguments, is declined, and the question is answered in words by the model.
- A tool reply that is blank is never shown. The request goes on to the model; any local reply that is still blank becomes the plain "couldn't write an answer" line.

## On the phone

Ask each in the chat (Online off is fine). Pass: a written answer, never an empty bubble, and the log has no `[ask] text 0 ms` with a blank bubble.

1. A question in your own words about how many days a leap year has. Expect a model answer (366).
2. The same in another language (German, Japanese, Spanish).
3. "How many days are in February 2028?" Expect the tool: 29 days.
4. "Is 2100 a leap year?" Expect the tool: No.
5. "What day of the week is 29 February 2028?" Expect the tool: a weekday.
6. "How many days until 25 December?" Expect the tool.
7. A date question about a name's birthday still reads the contact.

Log line to look for on 1 and 2 if the tool declined: no `[decide] a tool gave a blank reply` is needed; the answer comes from the model.
