# Phone retest: fix/asked-while-preparing

A question asked while the prompts are still being read in waits for as long as that takes and
says so; an answer that was given up on ("I stopped") does nothing more. Nothing here ran on a
phone.

Read the log with the tag `ReactNativeJS`, the lines that start `[ask]`, `[llm]`, `[decide]` and
`[lookup]`.

| #   | Do                                                                                                                           | Expect                                                                                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | Clear the app's data, finish set-up, and ask a question that needs a lookup as soon as the box takes text, in your own words | "Getting ready…" with the seconds counting until the prompts it needs are in, then the answer; never "took too long" while `[llm]` lines show prompts being read in |
| P2  | In the log of P1                                                                                                             | no `prefill side prompt` or `check prompt` line between the question and its answer, other than the read that was already running when it was asked                 |
| P3  | Ask a question and press Stop at once, before the first word; one that needs a lookup                                        | no `[lookup]` line after Stop; the next question is answered as usual                                                                                               |
| P4  | Only on a very slow phone or an emulator: when "took too long on this phone" appears, wait two minutes                       | no `[lookup]`, card or action after the `no progress for 120 s` line                                                                                                |
| P5  | Straight after P4, ask something else                                                                                        | it is answered once the old one has ended (at most 30 seconds after the model last did anything), and the old answer never appears                                  |
