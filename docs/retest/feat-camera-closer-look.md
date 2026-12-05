# Phone retest: a closer look at photos, several photos in one question

Branch `feat/camera-closer-look`. Nothing here was tried on a real phone: the closer look was
measured on the cloud bench only (docs/BENCH.md, "A closer look at photos"), and the cut from the
original is unit-tested on the JVM, not run on a device.

Use photos taken with the phone's own camera (12 MP or more), not screenshots.

## A closer look

1. Take a photo of a room or a shelf where something with writing is small in the frame (a
   label, a price tag, a number plate across a street). Attach it and ask what the writing says.
   Expect "Looking closer…" under the question, then an answer that reads the writing. Note the
   time to the answer.
2. Same photo, a question the whole picture answers ("what room is this?"). Expect an answer at
   once, with no "Looking closer…".
3. Take a photo with the Ask camera, send it, then ask a second question about a small thing in
   it without attaching anything ("what does the sign in the background say?"). Expect the closer
   look on the last photo.
4. Live camera on: ask about something small and far in view ("what is written on that box?").
   Expect a closer look at the frame it took.
5. Ask for an old photo by what is in it ("find my photo of the menu, what was the soup?").
   Expect the answer to come from the photo found on the phone, with a closer look if the text is
   small.
6. A small picture (a screenshot cropped to a thumbnail, under 768 px): ask about it. Expect a
   plain answer, never "Looking closer…".
7. Nothing in the chat ever shows the word LOOK (alone or with a number) in place of an answer.
8. `adb logcat | grep "\[look\]"`: one line per question that looked closer, with the number of
   looks, the time and the size of each part. No words from the photo or the question.

What to send back: for 1, 3, 4 and 5, whether the answer was right, the time, and the `[look]`
line. A closer look hands the model four pictures, so on a Pixel 5 expect it to add most of a
minute; say how long it took, and whether a second look ever started.

## Several photos

1. Attach three photos (three receipts, or three different objects), then one question ("which
   of these is the most expensive?", "what do these three have in common?"). Expect three chips
   in the composer, all three photos in the chat bubble, and an answer that uses all three.
2. Remove the middle chip before sending. Expect two photos sent.
3. Attach a seventh photo. Expect six chips still: the seventh takes the sixth's place.
4. After a three-photo question, ask "what was on the second one?". Expect it to know.
5. Memory use: with three photos on a Pixel 5, watch for the app being closed by the system
   (`adb logcat | grep -i lowmemory`). Say if it happens and with how many photos.

## iPhone

The same steps. The cut from the original and the extra photos are written for iPhone too, but
were not compiled here: say if the build fails in `VisionText.swift`, `Llm.swift` or
`SidekickNativeModule.swift`.
