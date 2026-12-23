# Retest: own downloads, hidden texts, a switch for an hour (branch fix/digest-own)

Nothing here was tried on a phone by the agent that wrote it. Unit tested (`NotificationFilterTest`,
`__tests__/message-sources-test.ts`, `__tests__/setting-end-test.ts`).

| Row | Do                                                                                              | Pass                                                                                              |
| --- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| D1  | **[DEVICE]** Let a model download run, then finish; ask what you missed each time               | the download is not listed                                                                        |
| D2  | **[DEVICE]** Download a file in the browser, then ask what you missed                           | that download may be listed                                                                       |
| D3  | **[DEVICE]** Android 15 or later: get a text with a sign-in code, ask to read your new texts    | one line that the phone hides it, with the app's name, in the app's language; no nameless entry   |
| D4  | **[DEVICE]** Miss a call, then ask for new texts                                                | the call is not listed as a text                                                                  |
| D5  | **[DEVICE]** Switch Wi-Fi or Bluetooth off for the next hour, in English and two more languages | it says you switch it yourself, that it won't come back by itself at that time, offers a reminder |
