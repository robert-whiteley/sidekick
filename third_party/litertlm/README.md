# Patched LiteRT-LM (a saved KV cache for the first question)

Google's LiteRT-LM 0.20.0 cannot save its KV cache to disk (`LitertState::Serialize()` and
`Load()` return "Not implemented", also in 0.20.1 and main). After a cold open the first
question waited for the 11 kB request-sorter prompt (about 2,540 tokens) to be read in: 32-35 s
on a Pixel 5, 52 s on the emulator (docs/research/kv-cache-and-continuous-context.md, section 7).
The patches here add the missing piece; the app (LlmEngine.kt) keeps the read-in prompt in a
file and loads it on the next cold open.

| Part             | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `patches/0001-*` | `LitertState::Serialize/Load/Deserialize` (host-memory KV buffers; all-zero 64 KiB blocks are skipped, so the file is the size of the used part), `SerializeLlmContext/RestoreLlmContext` (KV, processed tokens, the pending token and its embeddings, step), `ExecutionManager::SerializeContext/RestoreSerializedContext`, `SessionInterface::SaveContextToFile/RestoreContextFromFile`                                                                                                   |
| `patches/0002-*` | `ConversationConfig::SetPrefillCachePath`: with `prefill_preface_on_init`, `Conversation::Create` loads the preface's context from the file when it was made from the same text and settings, else reads the preface and saves it. JNI and Kotlin: `ConversationConfig(prefillCachePath = ...)`                                                                                                                                                                                             |
| `patches/0003-*` | `Conversation::AppendMessages`: reads whole messages (an earlier exchange) into a conversation's KV cache after what it holds, without generating, and adds them to its history (the template's difference, as the library's own rewind refill does). The app extends the kept chat history by its newest exchange instead of reading all of it again. JNI and Kotlin: `Conversation.appendMessages(messages)`                                                                              |
| `patches/0004-*` | `LlgConstraintProvider::Create` shares one LLGuidance tokenizer (its token trie and parser factory over the whole vocabulary) between the providers made for the same tokenizer and EOS and special tokens, while any of them is alive. Before, every conversation and clone made with a response format built its own: about 0.75 s on a desktop CPU before the first token of each constrained side pass, and its memory once per kept conversation (docs/retest/constrained-decoding.md) |
| `VERSION`        | the upstream tag the patches apply to, and the version the patched AAR is published under                                                                                                                                                                                                                                                                                                                                                                                                   |
| `maven/`         | the built AAR (a local Maven folder), committed by `.github/workflows/litertlm-aar.yml`                                                                                                                                                                                                                                                                                                                                                                                                     |

Only the CPU backend can save its context (its KV cache is plain host memory). GPU and NPU
return "not implemented" at save time, so nothing is written and the preface is read in as before.
Any problem with a file (missing, corrupt, made from other text or settings, another build)
means reading the preface as before; the app also deletes files it no longer needs.

## How it reaches the app

`modules/sidekick-native/android/build.gradle` reads the AAR from `third_party/litertlm/maven`
(a committed folder, so a local Gradle build, the CI builds and EAS builds all see the same files
with no download at build time) as `com.google.ai.edge.litertlm:litertlm-android:<PATCHED_VERSION>`.
Its dependency list (LiteRT, LiteRT GPU) is Google's own POM with the version changed. The AAR is
Google's published one with the Kotlin classes and `liblitertlm_jni.so` replaced by our build, for
`arm64-v8a` (phones) and `x86_64` (the emulator); the 32-bit ABIs are dropped (the app builds
neither). The library links LiteRT dynamically (`--define=litert_runtime_link_mode=dynamic`),
like Google's, so `libLiteRt.so` still comes from the LiteRT AAR.

iOS is unchanged: it uses Google's prebuilt `CLiteRTLM.xcframework` through the C API, which does
not expose preface prefilling at all. A Swift side would need the C API extended and the
xcframework rebuilt on a Mac runner; it keeps the old path (the sorter prompt is read in at
each cold open).

## Changing the patches

1. Clone upstream at the tag, apply the patches (`git am patches/*.patch`), edit, commit,
   `git format-patch` the commits back into `patches/`.
2. Push: the workflow rebuilds the AAR (long; the Bazel cache makes a second run shorter),
   and commits it to `maven/` on the branch.
3. Bump `PATCHED_VERSION` in `VERSION` and in `modules/sidekick-native/android/build.gradle`
   together, so Gradle never reuses a stale copy.

Licence: LiteRT-LM is Apache-2.0; the patches are under the same licence (THIRD_PARTY_NOTICES.md).
