# Retest: one pass fewer before a plain answer (perf/plain-passes)

Nothing here was tried on a phone. Android, Pixel 5, Online lookup off, spoken answers off, photo
indexing finished, and pictures kept by the camera (Seeing on for a minute, then off).

1. **[DEVICE: Pixel 5]** Ask five plain questions in one chat, typed. Pass: for some of them (about a third in the bench) the log has
   one `pass=asked` before `pass=answer`, not two, and the first word comes about 1.5 s sooner than on
   a build of main with #714 and without this.
2. **[DEVICE: Pixel 5]** Tell it to do something it has no tool for (delete a playlist, change a
   password). Pass: at no moment does it say this was done.
3. **[DEVICE: Pixel 5]** Ask where you left something the camera saw. Pass: the pictures are looked
   through, as before.
