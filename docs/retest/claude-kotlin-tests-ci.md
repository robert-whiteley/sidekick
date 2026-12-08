# Retest: Kotlin tests in CI, screenshots kept longer

Nothing here was tried on a phone by the agent that wrote it.

## Screenshot kept for later (Android)

1. Open another app, press the assistant key so the "screenshot waits" bar shows in Sidekick.
2. Leave it for 5 minutes, then ask "what's on my screen?".
   Pass: Sidekick answers about the screenshot (before, it was dropped after 2 minutes), and the
   question's bubble in the chat shows the screenshot like a photo.
3. Ask a follow-up later ("what was that screenshot about"). Pass: it answers from the same picture.

## CI

The `kotlin-tests` job of the CI workflow runs the native module's JVM unit tests; green is pass.
