# Retest: fix/fast-vectors-restart

Setup: Listen on, Live camera on with the fast model (TinyCLIP) downloaded, in front of a changing
scene.

1. **[DEVICE]** Leave Live on for 20 minutes, through at least one storage check (it runs on its own every few
   minutes; turning the phone's storage settings page on and off also triggers one).
   Pass: `SidekickCapture: journaled N frames (… M fast)` keeps M equal to N after the storage
   check; the camera does not restart at 2 fps when Live was set to another rate.
2. **[DEVICE]** Change the camera rate or lens in settings (the camera restarts).
   Pass: fast vectors carry on (`[frame] embedded in … ms (fast)` within a minute).
3. **[DEVICE]** If a fast embed ever fails, the log says why: `[frame] fast embed failed: …`, and the next frame
   is embedded again.

Not tried on a phone from the cloud session.
