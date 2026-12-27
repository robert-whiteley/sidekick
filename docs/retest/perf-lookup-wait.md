# Phone retest: perf/lookup-wait

The pass that writes a lookup's search words keeps its fixed instructions in a kept prompt, and
the chat says how many pages were found. Nothing here ran on a phone.

Pixel 5, a release build, the 2B model, Online on. Read the log with the tag `SidekickLlm` and the
lines that start `[llm]` and `[lookup]`.

| #   | Do                                                                                      | Expect                                                                                                                                               |
| --- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| L1  | Install over the build before, open, leave the app open and untouched for 5 minutes     | two more `check prompt i/n … read in and saved` lines than the build before                                                                          |
| L2  | After L1: ask three things that need looking up, in your own words                      | `words by model in N ms`: write N down for each and for the build before; expected about 1.7 s less; from the second lookup on no `base read` for it |
| L3  | Watch the line under the question during L2                                             | "Looking it up online…", then "Found N pages…" (1: "Found 1 page…"), then "Reading N sources…"; no page's name before the answer                     |
| L4  | Ask a follow-up to a looked-up answer that only makes sense with the question before it | the search words (tap the search line) name the thing the first question was about                                                                   |
| L5  | Ask what is on a medicine's or a food's label                                           | the count line names no product or page                                                                                                              |
