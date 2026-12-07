# Retest: no custom-instruction box (claude/wp1-owner-steps)

Nothing here was tried on a phone when it was written.

1. **[EMU]** Open Settings › Assistant. Pass: the page starts with Languages; there is no "How Sidekick answers" box anywhere in Settings, and asking "how do I change how you answer?" names no such setting.
2. **[EMU]** Install this build over one where "How Sidekick answers" held some text, open the app and ask "What is the capital of Spain?". Pass: a normal answer ("Madrid"), no crash; Export everything gives a `memory.json` without `howSidekickAnswers`.
