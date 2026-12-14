# Phone retest: dictation punctuation (branch `claude/asr-choice`)

1. **[DEVICE: dictate on the Pixel 5]** Tap the mic in the chat and say "so what time is the meeting tomorrow, and should I bring the laptop". The field shows capitals, a comma and a question mark; the words appear while talking (about every 0.7 s). Note the delay from the end of speech to the final text (earlier phone runs: 1.6 to 1.8 s for 7 s of audio) and any wrong words.
   Result 14 Dec 2026 (Pixel 5, replay debug fb8d947f): **PASS**. Laptop voice at 75 %: the field showed "So, what time is the meeting tomorrow? And should I bring the laptop?" (capitals, comma, question marks) while still listening; words appeared while talking. End-of-speech-to-final delay not measured (the UI reads were too slow). Side note: a second dictation, started by mistake with nobody speaking, added "Is it?" to the field within 3 s: a likely recognizer hallucination on room noise.
2. **[DEVICE: iPhone]** The same sentence on an iPhone (iOS 16.4 or later): capitals and punctuation show in the field, in Listening lines and in live captions.
   Result 14 Dec 2026 (Pixel 5, replay debug fb8d947f): SKIPPED: iPhone.
