package dev.sidekick.engine

/**
 * A side pass's constraint as the JS side sends it (GenerateOptions.constraintType and
 * .constraint; src/engine/constrain-logic.ts): a regular expression or a JSON schema the reply
 * must match (LiteRT-LM's response format, LLGuidance). Pure, so it is tested on the JVM.
 */
data class Constraint(val json: Boolean, val value: String) {
  companion object {
    /**
     * The constraint asked for, or null: none asked, an unknown type, an empty pattern, or a
     * conversation that can't take one ([canTake] false: not made with the response format on).
     */
    fun of(type: String?, value: String?, canTake: Boolean): Constraint? {
      if (!canTake || value.isNullOrBlank()) return null
      return when (type) {
        "json" -> Constraint(json = true, value = value)
        "regex" -> Constraint(json = false, value = value)
        else -> null
      }
    }
  }
}
