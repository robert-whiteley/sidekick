# Phone results, 2 Dec 2026 (b): audible checks on vc18, then vc19

Measured on the owner's Pixel 5 over adb. The owner approved all local phone tests, sound included.
Voices came from the laptop's Windows TTS ("Zira" as the owner, "David" as a bystander) and from FLEURS human clips (CC BY 4.0, loudness-normalised to −14 LUFS).
The laptop has no German or Japanese TTS voice, so the human clips stood in for German and Japanese speakers.
These are measurements only. No chats, contacts or other personal content are recorded here.

## Part 1: vc18 (1.0.3, sha 1cb6da0), Listen on, owner voice taught again (Zira, sim 0.82)

### Fails

- Spoken "yes" on a confirm card does nothing.
  - Setup: "Hey Sidekick, delete the reminder to water the test plants." The card appeared and was spoken: "Delete 1 reminder…? Delete / Cancel".
  - Owner "Yes." was heard as the owner (sim 0.88). It then went to `[decide] answer (A) in 3235 ms`, and the reply was "Yes? How can I help you further?". The card stayed open.
  - Owner "Yes, delete it." went to `[decide] do:delete_event (A)`, and the reply was "I can't find "delete it" in your calendar."
  - Tapping Delete on the card worked.
  - The reminder ask itself was set with no confirmation (`[decide] do:reminder`).
- The owner can't stop an answer with a short "Stop."
  - Owner "Stop." 3 s into a long answer: no barge-in check was logged, and the answer played to the end.
  - Owner "Stop. Wait a moment please." was logged as `barge-in voice check: similarity 0.17 (owner from 0.3)`, then `talked-over line not the owner's voice (similarity 0.24): dropped`.
  - A longer owner line works: "Okay, that's enough, thank you." gave `similarity 0.46 … barge-in (owner's voice)`, and the answer stopped at once.
- A slow wake word (Zira at rate −7) was missed 3 of 3 times.
  - There was no `wake word heard`; the line was only scored as overheard talk (`[voice] clip sims 1*=0.65–0.71`).
  - At rate −5 it works: question ready 2459 ms, decide 3.3 s.
  - Nothing ever stuck on "Thinking…" (0 of 5).
- False wake: "Hey sidekicks are really useful in films." (David) was answered with "Please provide more context…".
  - Log: `wake word heard`, `smart turn p=0.99`, `[decide] answer (B) 3340 ms`.
  - It is labelled "Person 2", not "You" (owner sim 0.15).
- Push-to-talk answers are not spoken, although Speak answers is on.
  - Tested with tap → talk → Send and with hold → talk → release, and Do Not Disturb off.
  - No AudioTrack started, and `[ask]` has no "voice after".
  - `AskScreen.tsx` only speaks when `voiced || hf` is true, so push-to-talk probably isn't marked `voiced`.
  - Wake-word answers are spoken.
- German interpreter, clip 3 ("Der Scotturb-Bus 403…") came out as "The scooter with 400 nine fair training meetings über cab the walk sync".
  - English heard on the German side wasn't caught: the English clip showed as German-side text and was "translated" to the same English.
  - Both should be fixed in vc19 (#176).

### Minor

- Two of seven owner wake asks were missed.
  - Both were "Hey Sidekick, what is the capital of Spain/Italy?", spoken soon after an answer.
  - There was no `wake word heard`; the lines were scored as overheard talk at sim 0.87.
  - "Hey Sidekick. What is…" with a pause worked.
- Bystander "Yes." was rejected at sim 0.20, exactly the SHORT_VOICE limit, which is borderline.
- The first owner ask after Listen came on had speech-to-text at 3384 ms (cold model). Later asks took 0.4–0.8 s.
- German interpreter, clip 1: "ihr Baby" was dropped (CER ~8%), and "Paare" became "pairs".
- Japanese → English: 群島 (archipelago) is still translated as "Gunma".
- English → German translation takes 7.2–7.3 s. There is no German TTS voice, so the output is text only.
  - The install screen only arrives in vc19 (#176), so it will be tested then.

### OK

- Bystander short lines in the follow-up window are rejected, 3 of 3. Log: `not the owner's voice … not taken as a question`.
  - "Okay." at 0.16.
  - "Sure." at 0.09.
  - "Yes." at 0.20.
- A bystander's real wake question was answered and labelled "Person 2" (by design).
- A bystander talking over an answer doesn't stop it (`similarity 0.02`).
- A wake ask spoken over an answer barges in (`[ask] barge-in while answering`).
- Interpreter, German → English:
  - Clip 2: CER ~2%, correct.
  - Hear 1.3–1.6 s warm (7.2 s cold), translate 3.6–4.4 s.
- Interpreter, English → German: CER 0, correct. Hear 1.2–1.4 s.
- Interpreter, Japanese → English: CER ~0 on 3 clips, correct apart from Gunma.
  - Hear 7.5 s cold, then 1.5–2.1 s. Translate 4.2–4.9 s.
- Interpreter, English → Japanese: correct. Hear 1.5 s, translate 7.9 s.
- Mic, tap → talk → Send: the live text was right. Decide 3.3 s.
- Mic, hold → talk → release: sent. Decide 3.0 s.
- Mic, Stop dictating: the text stays in the box, unsent, and the mic icon returns.
- A saved recording plays: Memory → Timeline → "Play the recording". The AudioTrack ran 152 537 frames at 48 kHz (3.2 s), matching the 0:03 label.
