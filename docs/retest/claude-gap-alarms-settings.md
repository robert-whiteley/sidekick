# Retest: alarms, next alarm, brightness, open app (claude/gap-alarms-settings)

On the phone (Android):

1. "Wake me up at 5:40 on weekdays": the Clock app gets a repeating alarm (Mon-Fri), no to-do. Pass: the alarm is in the Clock list.
2. "When is my next alarm?": answers from the phone's alarm, not the calendar. Pass: the time matches the Clock app.
3. "Turn the brightness all the way up": Brightness 100%. Pass: the slider is full (Sidekick asks for Modify system settings once).
4. "Open the clock app" with the phone offline: the Clock app opens. Pass: no "can't find an app called open_app".
5. "Turn Wi-Fi off": the Wi-Fi panel opens for one tap (Android 10+ does not let apps switch it).
6. "Turn on Do Not Disturb": the Allow card on first use, then Do Not Disturb is on.
   Not tried on a real phone from the build session.
