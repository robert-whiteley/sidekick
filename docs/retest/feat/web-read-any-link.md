# Retest: read any link (branch `feat/web-read-any-link`)

Nothing here was tried on a phone. Online must be on (the button at the top of the chat). After
each step, look at the answer and at the phone's log (`adb logcat | grep '\[link\]'`).

| #   | Do this in the chat                                                                   | Pass when                                                                                                                            |
| --- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Paste a news or Wikipedia article link with "summarise"                               | A summary with the page as its source. Log: `[link] page, N chars`                                                                   |
| 2   | Paste a link to a PDF (for example a public report) with "what is this about?"        | An answer from the PDF; a long one ends with "(From the first N pages of M.)". Log: `[link] file: pdf`                               |
| 3   | Paste a link that ends in `.jpg` or `.png` (a photo with text in it) and ask about it | The answer uses what is seen and the text in it. Log: `[link] file: image`                                                           |
| 4   | Paste a link to a `.csv` or `.xlsx` and ask for a total                               | The file shows as the chat's attachment and the total is exact. Log: `[link] file: csv` (or `zip` for .xlsx)                         |
| 5   | Paste a link to a `.docx` or `.pptx`                                                  | An answer from the document. Log: `[link] file: zip`                                                                                 |
| 6   | Paste an RSS feed address (a news site's `/feed` or `/rss`) with "what's new?"        | The newest entries by title. Log: `[link] page, N chars`                                                                             |
| 7   | Paste a public JSON API address and ask about a value in it                           | The value, read from the JSON                                                                                                        |
| 8   | Paste a YouTube link with "what is said in this video?"                               | An answer from the captions; if YouTube gave none, the answer ends with "(I could only read the video's title and description: …)"   |
| 9   | Paste a link to an `.mp3` (a podcast episode file) alone                              | The recording appears as the attachment with progress; when done, "ask again" answers from the transcript. Log: `[link] file: audio` |
| 10  | Paste a link to an `.mp4` under 150 MB alone                                          | As 9, with the video's pictures looked at too. Log: `[link] file: video`                                                             |
| 11  | Paste two article links with "compare these"                                          | Status shows "Reading link 1 of 2…", one answer, both pages as sources                                                               |
| 12  | Paste a link to a paywalled article (a large newspaper's subscriber piece)            | Either an answer ending "(This page is behind a paywall: …)" or "That page is behind a paywall, so I can't read it."                 |
| 13  | Paste a link to a page that needs a sign-in (a bank's or a mail site's inbox address) | "That page asks for a sign-in, so I can't read it."                                                                                  |
| 14  | Paste your router's address (the `http://…` on its label)                             | "I don't open addresses on a home or office network from a link." Nothing is fetched                                                 |
| 15  | Paste a short link (bit.ly or t.co) to an article                                     | The article is read (the redirect was followed)                                                                                      |
| 16  | Turn on flight mode, paste an article link, then turn flight mode off                 | A "waiting" card first; the answer arrives by itself once online                                                                     |
| 17  | Paste six links at once                                                               | The answer ends with "(I read the first 4 links; send the others separately.)"                                                       |
| 18  | Paste a link to a file over 30 MB (a large PDF)                                       | "That file is too big for me to download (over 30 MB)."                                                                              |

Both phones: the same steps. iPhone: step 9 and 10 need the recording reader, which the iPhone
build does not have yet; it says "Recordings can't be read on this phone yet."
