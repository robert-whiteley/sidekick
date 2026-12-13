# Voice UX: what other assistants do, what Sidekick adopted

Written 13 Dec 2026 on branch `claude/live-recall-1210`, after an owner report: the user starts talking before recording begins and the start of the sentence is cut off. Sources are the help pages and forum threads found by search that day. Nothing here was checked on a device (see `docs/retest/fix-voice-chat-echo.md`, steps 5 to 7).

## What the other apps say

- **ChatGPT voice.** Forum threads (community.openai.com: "Advanced Voice Mode keeps interrupting me", "Let users finish sentences in voice mode", "Voice Mode needs Push-to-Talk") report two faults: the turn ends on a short pause in the middle of a sentence, and the app answers over the user. The fixes people ask for are a longer wait before the turn ends, a push-to-talk mode, and a mute button. OpenAI's later voice model is reported to stop cutting people off mid-sentence.
- **Gemini Live** (support.google.com/gemini/answer/15274899, answer/15456140). Interrupt by speaking, or by tapping the screen when "Interrupt Live responses" is off. A Mute control turns the microphone off while the assistant keeps talking. A chat can carry on in another app (notifications must be on) and, with a setting, after the screen locks; Live cannot be started from a locked phone. With headphones the word "Stop" stops it.
- **Claude voice** (support.claude.com, "Use voice mode"). Hands-free listens continuously and answers at natural pauses; a separate push-to-talk (hold, release when done) is offered for noisy places; speaking or tapping Stop interrupts; key points show as the answer is spoken.
- **Siri and Google Assistant.** Not found in the search; their start-listening chime is common knowledge, not a researched source. Treated as: a short rising sound when listening starts, a falling one when it ends, silent in silent mode.

## Adopted

| Idea | What was built | Where |
| --- | --- | --- |
| No cut-off at the start | The recorder opens first: `startPtt` and `voiceChatStart` run before anything else in the tap handler. Nothing from before the tap is kept: the recorder's own buffer holds what is said after it until the loop reads it (the mic opens only for Listen or captions switched on, a tap, or voice chat and its reply window: `MicNeed`). While the speech models load, voice chat already keeps what is heard (`Backlog`). | `MicLoop.kt`, `Turns.kt`, `AskScreen.tsx` |
| Ready cue | A quiet two-note sound when listening starts (rising) and stops (falling); a single softer note when voice chat turns from speaking to listening. On silent, vibrate-only or Do Not Disturb it is a short buzz and never a sound. | `ListenCue.kt`, `listen-cue.ts` |
| Visible "I hear you" | An orb that swells with the voice (mic level about 12 times a second) in the "Listening" line and in the voice chat bar while it is the user's turn. Steady when the phone asks for reduced motion. | `ListenOrb.tsx`, `MicLevel` |
| Natural-pause endpointing with a grace period | Already there before this work: Smart Turn scores each pause and waits when the sentence is unfinished; push-to-talk has no end-of-speech check at all. Kept. | `TurnEnd`, Smart Turn |
| Live transcript while speaking | Already there: partial words stream into the status line and the dictation field. | `onPartialTranscript` |
| Interruption | Already there; now judged against the playback level as well (the mic must be louder than a quarter of what Sidekick is playing) and by voiceprint. | `BargeIn`, `OwnerBarge` |
| Ducking other audio | Already there: the voice takes transient audio focus with "may duck". | `Voice.kt` |
| Hold to talk | Already there: the composer's mic works held or tapped. | `Composer.tsx` |

## Rejected or left for later, with the reason

- **A separate "listening cue" switch.** Settings are listed in the sorter's prompt, so a new one needs a bench round (decide, fill). The cue shares the Vibrate switch for now.
- **Mute-mic button in voice chat.** Real need (ChatGPT and Gemini users ask for it) but it is a new control, a new state in the notification and a decision about what Listen does meanwhile. Not built; to do with the owner's say-so on the design.
- **Longer end-of-turn wait.** Smart Turn already decides per pause; a fixed longer wait would slow every answer. Not changed without phone timings.
- **Voice chat from a locked screen / background.** The listening service already runs with the screen off for Listen; whether voice chat should carry on locked is a privacy choice (the mic stays on in a pocket). Not changed.
- **Bluetooth headset route.** The mic loop uses the phone's voice-communication input, which Android routes to a connected headset; not verified on a headset. Device check only.
- **Cue played before the mic opens.** It would delay capture by the length of the sound. The cue plays while the mic is already recording, at low volume; in voice chat the echo canceller removes most of it. If the phone test hears it in the transcript, the first 120 ms of audio after the cue can be skipped when the mic was cold.
