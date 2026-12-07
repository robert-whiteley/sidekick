# Retest: feat/web-privacy (every request stripped to what it needs)

Nothing here was tried on a phone. Each step says what means pass.

1. **Quick fixes still work (the one thing to check first).** The update check now sends a fixed
   all-zero id instead of an id made for this install, and no crash text. Publish a small fix to
   the build's channel, open Sidekick on Wi-Fi with Settings → Advanced → Get quick fixes on, and
   wait a minute. Pass: the notice "A fix for Sidekick was downloaded" appears and the fix is there
   after closing and reopening. Fail: a `[quick-fix]` line with an error in the log. If Expo
   refuses the fixed id, remove `EAS-Client-ID` from `updates.requestHeaders` in `app.json` (and
   from the test in `__tests__/net-test.ts`) and say so in the privacy text.
2. **Model download, Android.** Clear the app's data and start it; the model download begins and
   finishes as before. Pass: the download notification completes and the chat opens. (The
   download now names the app instead of the phone model.)
3. **Model download, iPhone.** The same on an iPhone, including leaving the app during the
   download. Pass: it carries on in the background and finishes.
4. **Online lookup.** With Online lookup on, ask "who wrote Middlemarch", "what's the weather
   tomorrow" and "latest news about the Mars mission". Pass: answers with sources, as before.
5. **Google.** With Tasks sync on, add a to-do by voice; send an email you approve; run a Drive
   backup. Pass: each works as before (they no longer send cookies).
6. **Smart home.** With a Home Assistant box set up, "turn on the kitchen light". Pass: it turns on.
7. **What a server sees (optional, needs a computer).** Paste a link to a request-echo page you
   control and ask "what does this say". Pass: the request shows User-Agent
   `SidekickApp/1.0 (on-device assistant app)`, `Accept-Language: *`, and no Cookie or Referer.
