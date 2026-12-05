# Retest: feat/web-encyclopedia-build (the offline encyclopedia's data file)

Nothing to try on a phone: this adds only the build of the data file, which no app code uses yet.

1. On GitHub, run the workflow "Offline encyclopedia" (Actions → Offline encyclopedia → Run
   workflow) without publish. Pass: the run's summary shows the number of articles (about
   200,000 or more), the file's size and SHA-256, and sensible titles for the four trial
   searches (for "photosynthesis" the first title is Photosynthesis).
2. Only if the file is to be hosted here (see ARCHITECTURE.md, "Offline encyclopedia data"): run
   it again with publish ticked. Pass: a pre-release named `encyclopedia-simple-<snapshot>`
   appears under Releases with one `.sqlite` file, and its notes name Simple English Wikipedia
   and CC BY-SA 4.0. The app's "latest release" is unchanged (it is marked pre-release).
