# Check in a car: Sidekick while Android Auto is connected

Branch `feat/surface-android-auto`. No code changed: Android Auto has no app kind an assistant fits
(`docs/decisions/0011-android-auto.md`). One thing is worth knowing from a real car, parked.

| #   | Do                                                                                 | Result to note                                                            | Where                                      |
| --- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------ |
| 1   | Connect the phone to Android Auto, Listen on. Say the wake word and ask a question | Does Sidekick hear it, and is the answer spoken through the car speakers? | **[DEVICE: a real car with Android Auto]** |
| 2   | The same over plain Bluetooth (no Android Auto)                                    | The same two answers                                                      | **[DEVICE: Bluetooth in a car]**           |

Either result is fine; it only tells us what to say in the app's help about driving.
