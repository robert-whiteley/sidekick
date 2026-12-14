# Retest: screen polish, second pass (claude/polish-2-1214)

Jest covers the strings (`__tests__/no-raw-text-test.ts`, `__tests__/i18n-test.ts`) and the tab strip (`__tests__/tabs-test.tsx`). Emulator flows for looking: `demo_screens` (every Memory tab with loaded data, 360 dp, text 1.3 and 2.0, light and dark) and `first_run_large` (first run at 360 dp, text 200%). The rows below need the real phone.

1. **[DEVICE: translated screens]** Phone language German (then one more, for example Japanese). Walk Memory (all tabs), a person, a note, Settings pages, Storage, About, What's new. Pass: no English sentence or button is left on any of them except product names and the wake phrase; text reads naturally.
2. **[DEVICE: notification small icon]** Create a routine that fires in a minute, and a reminder. Pass: the status bar shows a white Sidekick glyph (ring, dot, spark), not a grey or white square; the pulled-down notification shows it in blue.
3. **[DEVICE: Memory tabs at 200% text]** Text size at the largest, open Memory. Pass: the tab strip fades at the right edge while more tabs are hidden, scrolls to show the tab you open, fades on the left once scrolled; every tab can be reached.
4. **[DEVICE: splash and icon]** Cold start in light and dark theme, and with themed icons on (Android 13+). Pass: the splash shows the Sidekick icon centred on the theme's background without a white flash in dark; the home-screen icon is crisp in round and squircle masks and the themed icon is one clean glyph.
5. **[DEVICE: first run at large text]** Fresh install, text size at the largest. Pass: every first-run step (setup progress, what Sidekick may use, buttons under the list) is readable and its buttons can be reached by scrolling.
6. **[DEVICE: memory links]** Open Memory, then from the chat tap a link that opens another tab (for example a kept note's "Remember" link). Pass: the tab shown is the one linked, not the one you were on.
