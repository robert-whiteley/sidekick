# 11. Android Auto: not built, because Play has no category for an assistant

Date: 2026-12-05 · Status: decided (not built) · Asked for as part of "more ways into Sidekick"

## The wish

Ask Sidekick by voice and hear the answer while driving, on the car's screen through Android Auto,
with nothing that distracts the driver.

## What Google allows in the car

Android Auto only shows apps of the kinds Google lists
([supported app categories](https://developer.android.com/training/cars#supported-app-categories),
read 5 Dec 2026):

| Kind                                           | What it is for                               | Play tracks                 |
| ---------------------------------------------- | -------------------------------------------- | --------------------------- |
| Media (audio)                                  | browse and play music, radio, audiobooks     | all                         |
| Communication: messaging notifications         | incoming messages read aloud, reply by voice | all                         |
| Communication: templated messaging and calling | conversation lists, calls                    | internal and closed testing |
| Navigation                                     | turn-by-turn directions                      | all                         |
| Point of interest                              | parking, charging, fuel                      | all                         |
| Internet of things                             | garage door, lights, home security           | all                         |
| Weather                                        | weather here and on the route                | all                         |
| Games (parked only)                            | games while parked                           | all                         |

There is no assistant, voice-chat or "ask a question" kind. The car's assistant is Gemini or Google
Assistant, and the only thing it does for other apps is open them or pass media and navigation
commands.

Every car app is reviewed against the
[car app quality guidelines](https://developer.android.com/docs/quality-guidelines/car-app-quality)
before Play accepts it. Three of them close the two routes that would work technically:

- **PC-1 (all apps):** "The app must not include features outside the app types intended for cars."
- **MF-5 (messaging):** "The app must implement a peer-to-peer messaging service and not
  notification services, such as those for weather, stocks, and sport scores." MF-1: "The app must
  receive incoming messages."
- **IN-1:** notifications only when relevant to the driver's needs.

## The two routes, and why each fails review

1. **Messaging notifications.** Technically the neatest: Sidekick would post its answer as a
   `MessagingStyle` notification from "Sidekick", Android Auto would read it aloud, and the driver's
   voice reply would come back as the next question. No screen of our own, so nothing to distract.
   It fails MF-5 and MF-1: it is not messages between people, and an answer from the app itself is
   exactly the "notification service" the rule names.
2. **A media session.** Sidekick would appear as an audio app whose "tracks" are answers, with voice
   search (`onPlayFromSearch`) carrying the question. It fails PC-1: the media kind is for
   browsing and playing audio content, and Google requires media apps to handle "play …" voice
   commands for that content (VC-1). An assistant dressed as a music player is a feature outside
   the kind. Play reviews the car part with the app's release, so a rejection would also
   hold up the phone update.

The templated routes (Car App Library) are open only to navigation, point of interest, internet of
things and weather apps, or to messaging and calling in testing tracks. None fits.

So nothing is built. Declaring a car category Sidekick does not belong to would be a policy breach
on the one Play listing the app has, for a feature Google would then remove.

## What a driver has today, without Android Auto

- The phone's sound goes to the car over Bluetooth, so Sidekick's spoken answers are heard through
  the car's speakers.
- Driving and walking mode (Settings → Assistant, automatic by default): answers are spoken, what is
  about to be done is read back, the buttons are bigger.
- Hands-free ways to ask on the phone: the wake word with Listen on, the headset button, the Quick
  Settings tile and the assistant gesture when Sidekick is the phone's assistant.
- Not known: whether the phone's microphone stays with Sidekick while Android Auto is connected (the
  car may take it for calls and for Gemini). It needs a check in a car.

## What would change this

- Google adds an assistant or "conversational" kind for cars, or opens voice input to other apps.
  Then the messaging-style design above (voice in, speech out, no screen) is the one to build, and it
  is small: one notification channel, a reply action, and the answer path the chat already has.
- Sidekick gains real person-to-person messaging. Not planned.

## Not done

No code changed. No car was used; the reading is of Google's published rules only, which change (the
page was updated in September 2026).
