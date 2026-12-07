# Retest: music, podcasts, video, photo library (feat/int-media)

Nothing here has been tried on a real phone. Settings → Connections: Phone controls "Play songs, albums
and podcasts by name" and Music and media must be on (they are by default).

## Android (Pixel)

1. **[DEVICE: Spotify with an account]** "Play Dancing Queen on Spotify" (Spotify installed). Pass: Spotify opens; the reply says "Asked Spotify to play". Spotify may only show results: the reply says to tap one. Log: no `[media] open failed`.
2. **[EMU]** "Play Despacito on YouTube". Pass: YouTube opens at results for Despacito; the reply says "Opened YouTube at a search", not "Playing".
3. **[DEVICE: Netflix with an account]** "Watch The Crown on Netflix". Pass: Netflix opens at its search.
4. **[EMU]** "Play jazz" (no app). Pass: the default music app is asked.
5. **[EMU]** "Play something on Tidal" with Tidal not installed. Pass: "Tidal isn't installed."
6. **[DEVICE: notification access, a music app playing]** Result 7 Dec 2026 (Pixel 5): **FAIL**. YouTube Music playing. "Jump forward 30 seconds" → `do:timer` (a 30 s timer named "Jump forward 30 seconds"); "Go back 15 seconds" → `do:repeat` (repeated the timer reply). No seek. With music playing in any app and Notification access on: "Jump forward 30 seconds", "Go back 15 seconds". Pass: the song moves, reply "Jumped ahead 30 seconds." A player without seek (a live stream): "Nothing is playing that I can jump in".
7. **[DEVICE: notification access, a music app playing]** Result 7 Dec 2026 (Pixel 5): **PASS**. "Playing: Flower In A Hurricane … by Justice, Tame Impala, SZA …, from … (YouTube Music)." "What's playing?" Pass: "Playing: Title by Artist, from Album (App)."

## iPhone

1. **[DEVICE: iPhone]** "Play Dancing Queen on Spotify" (Spotify installed). Pass: Spotify opens at the search; reply "Opened Spotify at a search".
2. **[DEVICE: iPhone]** Same with Spotify deleted. Pass: "Spotify isn't installed on this iPhone." and no browser opens.
3. **[DEVICE: iPhone]** "Play <a song that is in your music library>" (no app). Pass: the "Media & Apple Music" prompt appears once; the song starts in the Music app; reply "Playing ... from your music library."
4. **[DEVICE: iPhone]** "Play <a song not in the library>". Pass: Music opens at a search for it.
5. **[DEVICE: iPhone]** With the Music app playing: "Pause", "Skip", "Jump back 15 seconds", "What's playing?" Pass: each works. With Spotify playing: "Pause" says only Apple's Music app can be controlled.
6. **[DEVICE: iPhone]** Settings → Connections shows Phone controls and Music and media with the iPhone wording, only the play and music switches.
7. **[DEVICE: iPhone]** Photos (Phone search on, a photo just found): "Add it to my Holiday album". Pass: a new or existing album holds the photo; reply "Added ... to the album". "Favourite it" marks the heart in Photos. iOS may show its own prompt for write access.
