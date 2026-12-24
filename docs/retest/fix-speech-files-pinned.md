# Retest: setup finishes again, and a wrong download stops (fix-speech-files-pinned)

On 24 Dec 2026 the English speech archive on GitHub (k2-fsa/sherpa-onnx, not ours) was replaced by a
different model under the same name. Its checksum no longer matched, so a new Android phone could not
finish setup: the app deleted the file and fetched all 482 MB again on every network change, with no
end and no word about it. The iPhone uses Apple's speech recognition and was not affected.

What changed:

- The English speech model comes file by file from a Hugging Face revision that cannot change. The
  files are the ones in the archive the app was tested with, compared byte for byte. They are not
  compressed: 661 MB to download instead of 482, and less free space needed while setting up.
- A file with a wrong checksum is fetched once more on Wi-Fi, never by itself on mobile data. Then
  it stops, says so in plain words and waits for Try again, also after the app is reopened.
- A phone that has the speech model already downloads nothing.

Rows (**[DEVICE]** needs the phone):

1. Fresh install on Wi-Fi: setup finishes and the chat opens (emulator).
2. **[DEVICE]** Update over an app that is set up: no download starts, "Hey Sidekick" and dictation
   work as before.
3. **[DEVICE]** Fresh install on mobile data: the card's size matches the page's, and Wait for
   Wi-Fi downloads nothing.
