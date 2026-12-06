package dev.sidekick.engine.frames

import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/** Fast frame-embedder functions, registered by one line in SidekickNativeModule.kt. */
fun ModuleDefinitionBuilder.frameFastFunctions() {
  /** The unit vector of a question's 77 CLIP token ids, in the space of the frames' fast vectors. */
  AsyncFunction("embedTextFast") { modelPath: String, ids: List<Double> ->
    FastEmbedder.embedText(modelPath, FloatArray(ids.size) { ids[it].toFloat() }).map { it.toDouble() }
  }
}
