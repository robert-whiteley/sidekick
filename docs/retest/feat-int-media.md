# Retest: music, podcasts, video, photo library (feat/int-media)

Nothing here has been tried on a real phone. Settings → Connections: Phone controls "Play songs, albums
and podcasts by name" and Music and media must be on (they are by default).

## Android (Pixel)

1. "Play Dancing Queen on Spotify" (Spotify installed). Pass: Spotify opens; the reply says "Asked Spotify to play". Spotify may only show results: the reply says to tap one. Log: no `[media] open failed`.
2. "Play Despacito on YouTube". Pass: YouTube opens at results for Despacito; the reply says "Opened YouTube at a search", not "Playing".
3. "Watch The Crown on Netflix". Pass: Netflix opens at its search.
4. "Play jazz" (no app). Pass: the default music app is asked.
5. "Play something on Tidal" with Tidal not installed. Pass: "Tidal isn't installed."
6. With music playing in any app and Notification access on: "Jump forward 30 seconds", "Go back 15 seconds". Pass: the song moves, reply "Jumped ahead 30 seconds." A player without seek (a live stream): "Nothing is playing that I can jump in".
7. "What's playing?" Pass: "Playing: Title by Artist, from Album (App)."

## iPhone

1. "Play Dancing Queen on Spotify" (Spotify installed). Pass: Spotify opens at the search; reply "Opened Spotify at a search".
2. Same with Spotify deleted. Pass: "Spotify isn't installed on this iPhone." and no browser opens.
3. "Play <a song that is in your music library>" (no app). Pass: the "Media & Apple Music" prompt appears once; the song starts in the Music app; reply "Playing ... from your music library."
4. "Play <a song not in the library>". Pass: Music opens at a search for it.
5. With the Music app playing: "Pause", "Skip", "Jump back 15 seconds", "What's playing?" Pass: each works. With Spotify playing: "Pause" says only Apple's Music app can be controlled.
6. Settings → Connections shows Phone controls and Music and media with the iPhone wording, only the play and music switches.
7. Photos (Phone search on, a photo just found): "Add it to my Holiday album". Pass: a new or existing album holds the photo; reply "Added ... to the album". "Favourite it" marks the heart in Photos. iOS may show its own prompt for write access.
