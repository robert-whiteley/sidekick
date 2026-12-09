# Retest: how soon a typed question answers (Pixel 5)

Nothing here was tried on a phone by the agent that wrote it; the numbers in docs/BENCH.md
("Latency") are worked out from the app's real prompts and the Pixel 5's measured reading and
writing speed. Use a build of this branch, Online off, the Chat model Gemma 4 E2B, and read the
`[hw] llm-answer pass=...` and `[decide]` lines from the phone's log.

## 1. First word of a plain question

1. **[DEVICE: first word, empty chat]** Start a new chat, leave the app idle for 60 s, type "What is the tallest mountain in Scotland?". Pass: the first word of the answer shows in under 3 s from Send (target 2 s); note the `sorter` and `answer` ttft values.
2. **[DEVICE: first word, typical chat]** After 6 exchanges of ordinary questions, type another standalone question within a minute. Pass: first word under 6 s; note the `reply`, `sorter` and `answer` values and that there are 3 passes.
3. **[DEVICE: first word, full chat]** Talk until the chat has compacted once (about 2,500 tokens, 12 turns), with 4 recent things in the chat (a photo, a file, two answers), then ask a standalone question. Pass: first word under 7 s; no `[chat] the model's chat is full` line.

## 2. A tool with no arguments

1. **[DEVICE: no-argument tool]** Say "Repeat that" after any answer. Pass: the `[decide] repeat args repeat` line reads `in 0 ms` and no `pass=arguments` line follows it.
