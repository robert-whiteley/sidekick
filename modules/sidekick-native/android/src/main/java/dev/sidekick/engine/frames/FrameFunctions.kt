package dev.sidekick.engine.frames

import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/** Fast frame-embedder functions, registered by one line in SidekickNativeModule.kt. */
fun ModuleDefinitionBuilder.frameFastFunctions() {
  /** The unit vector of a question's 77 CLIP token ids, in the space of the frames' fast vectors. */
  AsyncFunction("embedTextFast") { modelPath: String, ids: List<Double> ->
    FastEmbedder.embedText(modelPath, FloatArray(ids.size) { ids[it].toFloat() }).map { it.toDouble() }
  }

  /** A picture file's fast vector (int8 as numbers), for a shared video's pictures; null if unreadable. */
  AsyncFunction("embedImageFast") { modelPath: String, path: String ->
    FastEmbedder.embedImageFile(modelPath, 2, path)?.map { it.toDouble() }
  }
}
