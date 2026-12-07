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

## Part 2: keep periods with estimates

Settings → Storage (and Settings → Camera & audio → Keep) on an Android phone.

| Do                                                                                                             | Pass                                                                                                                                   | Where                   |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Open Keep video for and look at every option (T1)                                                              | Each shows "≈ N GB · fits" or "≈ N GB · does not fit (X GB free)". For 8 h of filming a day, 1 week is about 28 GB, 1 day about 4 GB.  | **[EMU]**               |
| Film for a day or more, then reopen it                                                                         | The numbers follow the hours the camera really ran (the 8 h default is replaced after the first whole day).                            | **[EMU]**               |
| Open Keep camera stills for / Keep small pictures for / Keep conversation audio for                            | Each option has an estimate; "Forever" says "a year". Keep small pictures defaults to Forever.                                         | **[EMU]**               |
| Choose options that together are more than the free space                                                      | The Storage screen says they do not fit and offers "Keep less so it fits"; tapping it opens a sheet listing the changes (type DELETE). | **[EMU]**               |
| Type "keep video for a week" in the chat (T10)                                                                 | The confirmation sheet says what is deleted or kept, then "It would use ≈ 28 GB · does not fit (…)"; applying changes the picker.      | **[CLOUD: video_more]** |
| Keep video for 2 hours; film 5 hours on the charger (T2)                                                       | The video folder is at most 2 hours plus a segment; the keyframes, text and vectors of all 5 hours are still searchable.               | **[EMU]**               |
| Ask for something from hour 1 after that (T3)                                                                  | Says the video is no longer kept and shows the keyframe or thumbnail (needs the recall work of area D).                                | **[EMU]**               |
| Film 1 hour at the default profile and compare the video folder's growth with the shown per-hour estimate (T4) | Within 15%. (Does the 480p/HEVC profile row exist yet? It needs the camera area's profiles; the estimate already knows their sizes.)   | **[EMU]**               |
| Keep camera stills 30 days, small pictures forever, set the phone's clock 40 days forward on a test build (T6) | 640 px stills older than 30 days are gone, thumbnails remain and are thinned; log `[retention] N small pictures deleted`.              | **[EMU]**               |
| Fill the phone to under the reserve (T7)                                                                       | Oldest video goes first; a notice; no text or vectors are deleted.                                                                     | **[EMU]**               |

## Part 3: scenes and forgetting a video

| Do                                                                                                  | Pass                                                                                                                                    | Where                                                              |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Film a desk, then walk to another room for a few minutes, on the charger, wait for the hourly check | `[scenes] N made from M frames` in the log; the scenes' spans follow where you were (two scenes for two places, or a gap of 5 minutes). | **[DEVICE: the real camera in two rooms, an hour on the charger]** |
| Run the check again straight away                                                                   | No second `[scenes]` line for the same frames.                                                                                          | **[EMU]**                                                          |
| "Forget this video" on a link video (after the video work lands)                                    | A sheet says how many passages and pictures; after DELETE nothing of the video is found by a question, and the storage screen shrinks.  | **[EMU]**                                                          |
| Delete the last hour, then ask what the camera saw in it (T8)                                       | Says nothing was seen; no scene of that hour is left.                                                                                   | **[EMU]**                                                          |

## Part 4: forget a stretch of time

| Do                                                                   | Pass                                                                                                                                                                                                                                        | Where     |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Film for 15 minutes, then say or type "forget the last ten minutes"  | A sheet "Delete the last 10 minutes?" with a count; nothing is deleted until DELETE is typed; after it the camera pictures, their thumbnails, audio and video text of those minutes are not found by a question, the earlier 5 minutes are. | **[EMU]** |
| Say "delete everything you kept between 2 and 3 yesterday afternoon" | The sheet names that span; after DELETE only that span is gone.                                                                                                                                                                             | **[EMU]** |
| Say "forget the last ten minutes" and say no / close the sheet       | Nothing is deleted.                                                                                                                                                                                                                         | **[EMU]** |
