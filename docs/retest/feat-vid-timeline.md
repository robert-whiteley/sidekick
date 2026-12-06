# Retest: timeline memory and retention (feat/vid-timeline)

Not tried on a phone: written from the code and the tests (which run on SQLite on a laptop, with
plain tables standing in for sqlite-vec). Plan test numbers (live-video-plan, section 10.5) are
in brackets. Needs the build with this branch; nothing else of the live-video work is needed for
the first part.

## Part 1: the schema and forgetting

| Do                                                                                               | Pass                                                                                                                                                | Where     |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Update over an installed build with memories, open the app, ask "what did I do today?"           | Opens as before; no `[db]` error line; the old memories answer.                                                                                     | **[EMU]** |
| With the live camera on for a few minutes, then Settings → Your data → delete the last hour (T8) | The frames of that hour are gone from the Timeline; asking what the camera saw then says nothing was seen; `[storage] reclaim` logs a smaller file. | **[EMU]** |
| Export everything (T9)                                                                           | `memory.json` has `frames`, `scenes`, `videos` and `videoSegments` next to `moments`.                                                               | **[EMU]** |
| Delete everything (T9)                                                                           | No files left under the camera's `frames`, `stills` and `video` folders; storage screen shows 0 for stills and video.                               | **[EMU]** |
