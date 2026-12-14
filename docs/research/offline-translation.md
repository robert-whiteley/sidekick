# Offline translation: Gemma speed against a dedicated engine (2026-12-14)

Ledger item `app-translation-bergamot`; ADR 0006 held the dedicated engine back unless Gemma proves too slow.

## Gemma numbers (existing bench data)

- Pixel 5, interpreter turn after the latency work: median 5.3 s, p90 6.0 s, first words after 3.2 s (about 5
  tokens a second). Emulator after the change: 1.7 to 2.0 s a turn. Target: translated text under 2 s, speech under 3 s.
- So Gemma on the Pixel 5 misses the 2 s text target by about 3 s; the item `app-interpreter-latency` already
  records that under 2 s is not expected from Gemma on that phone.

## Bergamot path, measured

- Runtime: bergamot-translator is MPL-2.0 (file-level copyleft; fine for linking, changes to its own files stay
  MPL). Upstream builds only for WebAssembly (`build-wasm.sh`, emscripten 3.1.8); there is no Android or iOS native
  build, so the app would run it in a hidden WebView, or we would maintain an NDK port.
- Models: Mozilla's `firefox-translations-models` is MPL-2.0 (repository licence read via the API). Per direction
  about 15 to 18 MB for tiny, about 25 MB for base-memory, 48 MB for English-Japanese; two directions a language.
  The repository says it is no longer maintained, and in the CI spike (`bergamot-spike.yml`) its large files were
  gone from the Git LFS server (HTTP 410), so there is no dependable source for the models; we would have to
  retrain or host a copy.
- The WASM build in CI failed on the toolchain (a vendored dependency demands CMake older than 3.5), so a speed
  figure on a phone was not produced.
- Control decisions (end, language change, no-reply) are made by Gemma in the same reply as the translation
  (`src/engine/interpreter.ts`); a separate engine needs a second pass for them.

## Decision

Not built in this change: no maintained model source, no native engine, the interpreter needs a redesign, and the
phone speed that would justify it is not measured yet (DEVICE row 12 in `docs/retest/packs-more.md`). The item stays
open with these numbers; if the phone row shows the Pixel 5 stays over 3 s a turn, the next step is to host the
tiny models ourselves and ship the WebView runtime.
